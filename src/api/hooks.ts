import { useRef } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { api, ApiError, errorMessage, retryWhileDown } from './client';
import { allJobs } from '../lib/exportJobs';
import { toast } from '../lib/toast';
import type {
  AppAnalytics,
  CompanyPageData,
  SavedSearch,
  AppEvent,
  AppNotification,
  AppStatus,
  Contact,
  EventKind,
  CompaniesList,
  DismissReason,
  Job,
  JobDetail,
  JobList,
  CoverLetter,
  IndustriesList,
  SettingsView,
  Settings,
  RunsList,
  Stats,
  InterviewPrep,
  PracticeFeedback,
  PracticeThread,
} from './types';

export interface JobsParams {
  q?: string;
  industry?: string;
  category?: string;
  min_score?: number;
  /** A year's pay; an hourly rate counts 2,080 hours. Jobs stating no pay are left out. */
  min_pay?: number;
  sponsorship?: string;
  work_mode?: string;
  status?: string;
  /** 1: only archived applications. */
  archived?: number;
  /** 1: only jobs from companies the user follows. */
  followed?: number;
  since?: string;
  posted_within?: number;
  sort?: string;
  limit?: number;
  offset?: number;
}

function toQuery(params: object): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '' || v === false) continue;
    sp.set(k, String(v));
  }
  const s = sp.toString();
  return s ? `?${s}` : '';
}

/** Today's list, unfollowed or followed only: the one fetch behind every ['today'] query. */
export const fetchToday = (followed = false) => api<JobList>(followed ? '/api/today?followed=1' : '/api/today');

/**
 * The review queue. Polls every 4s in the 3 minutes after a profile save,
 * every 20s only while grading is actively running or ungraded is falling,
 * otherwise every 5 minutes (or right after the next scheduled pass, #402).
 */
export function useToday(profileUpdatedAt?: string, followed = false) {
  const prevUngraded = useRef<number | null>(null);
  return useQuery({
    queryKey: followed ? ['today', 'followed'] : ['today'],
    queryFn: () => fetchToday(followed),
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const justSaved =
        profileUpdatedAt != null && Date.now() - new Date(profileUpdatedAt).getTime() < 3 * 60_000;
      if (justSaved) return 4_000;
      const data = query.state.data;
      const ungraded = data?.ungraded ?? 0;
      const falling = prevUngraded.current != null && ungraded < prevUngraded.current;
      prevUngraded.current = ungraded;
      if (ungraded > 0 && (data?.grading_active || falling)) return 20_000;
      if (ungraded > 0 && data?.next_pass_at) {
        const until = new Date(data.next_pass_at).getTime() - Date.now();
        if (until > 0 && until < 5 * 60_000) return until + 15_000;
      }
      return 5 * 60_000;
    },
  });
}

/** The query behind useJobs, for lists that need several at once (useQueries). */
export function jobsQuery(params: JobsParams) {
  return {
    queryKey: ['jobs', params] as const,
    queryFn: () => api<JobList>(`/api/jobs${toQuery(params)}`),
  };
}

export function useJobs(params: JobsParams) {
  return useQuery(jobsQuery(params));
}

/** Every job in a tracker stage (or the archive), however many there are (#446). */
export function trackedQuery(params: Pick<JobsParams, 'status' | 'archived'>) {
  return {
    queryKey: ['jobs', params] as const,
    queryFn: async (): Promise<JobList> => {
      const jobs = await allJobs(toQuery(params).slice(1));
      return { jobs, count: jobs.length };
    },
  };
}

export function useTracked(status: AppStatus) {
  return useQuery(trackedQuery({ status }));
}

export function useJob(id: number | null) {
  return useQuery({
    queryKey: ['job', id],
    queryFn: () => api<JobDetail>(`/api/jobs/${id}`),
    enabled: id != null,
  });
}

/** The browser's time zone, so "today" in stats is the user's own day. */
export const TZ = (() => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
})();

export function useStats() {
  return useQuery({
    queryKey: ['stats'],
    queryFn: () => api<Stats>(`/api/stats?tz=${encodeURIComponent(TZ)}`),
    refetchInterval: 5 * 60_000,
  });
}

/**
 * Latest run; polls every 60s while a run is in flight, pausing when the tab is hidden (#402).
 */
export function useLatestRun() {
  return useQuery({
    queryKey: ['runs', 'latest'],
    queryFn: () => api<RunsList>('/api/runs?limit=1'),
    refetchIntervalInBackground: false,
    refetchInterval: (query) => {
      const run = query.state.data?.runs[0];
      return run?.status === 'running' ? 60_000 : false;
    },
  });
}

export function useCompanies() {
  return useQuery({
    queryKey: ['companies'],
    queryFn: () => api<CompaniesList>('/api/companies'),
  });
}

export function useIndustries() {
  return useQuery({
    queryKey: ['industries'],
    queryFn: () => api<IndustriesList>('/api/industries'),
    staleTime: 5 * 60_000,
  });
}

/** Maps an industry id to its label (the id itself until labels load). */
export function useIndustryLabel(): (id: string) => string {
  const { data } = useIndustries();
  const labels = new Map((data?.industries ?? []).map((i) => [i.id, i.label]));
  return (id) => labels.get(id) ?? id;
}


/** Optimistic application update across the job detail + every list. */
/** Statuses that keep a job in Today's review queue: none yet, or only saved. */
export const inReview = (status: AppStatus | null | undefined) => status == null || status === 'saved';

/**
 * Sets a job's status (null takes it off the tracker). Every cached list
 * changes at once: the tracker's columns move the job, and Today drops a
 * job once it is applied to or dismissed. restore undoes a removal: the
 * server puts the application back whole, with its dates, contact and
 * interviews.
 */
export function useUpdateApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; status: AppStatus | null; notes?: string; reason?: DismissReason; restore?: boolean }) =>
      v.restore
        ? api<JobDetail>(`/api/jobs/${v.id}/application/restore`, { method: 'POST' })
        : v.status == null
        ? api<JobDetail>(`/api/jobs/${v.id}/application`, { method: 'DELETE' })
        : api<JobDetail>(`/api/jobs/${v.id}/application`, {
            method: 'PUT',
            body: JSON.stringify(v),
          }),
    onMutate: async (v) => {
      await qc.cancelQueries();
      const prev = new Map<QueryKey, unknown>();
      const patch = (j: Job): Job =>
        j.id === v.id
          ? {
              ...j,
              application_status: v.status,
              application_notes: v.notes ?? j.application_notes,
              dismiss_reason: v.status === 'not_interested' ? (v.reason ?? null) : null,
            }
          : j;
      const lists = [
        ...qc.getQueriesData<JobList>({ queryKey: ['jobs'] }),
        ...qc.getQueriesData<JobList>({ queryKey: ['today'] }),
      ];
      const moved = lists.flatMap(([, d]) => d?.jobs ?? []).find((j) => j.id === v.id);
      for (const [key, data] of lists) {
        if (!data) continue;
        prev.set(key, data);
        // Lists filtered by status (the tracker's columns) lose or gain the job right away,
        // and Today, the review queue, loses it once it is dealt with.
        const status = (key[1] as JobsParams | undefined)?.status;
        let jobs = data.jobs.map(patch);
        if (key[0] === 'today' && !inReview(v.status)) jobs = jobs.filter((j) => j.id !== v.id);
        else if (status && status !== v.status) jobs = jobs.filter((j) => j.id !== v.id);
        else if (status && moved && !jobs.some((j) => j.id === v.id)) jobs = [patch(moved), ...jobs];
        qc.setQueryData(key, { ...data, jobs });
      }
      const job = qc.getQueryData<JobDetail>(['job', v.id]);
      if (job) {
        prev.set(['job', v.id], job);
        qc.setQueryData(['job', v.id], { ...patch(job), deep: job.deep });
      }
      return { prev };
    },
    onError: (err, _v, ctx) => {
      for (const [key, data] of ctx?.prev ?? []) qc.setQueryData(key, data);
      toast.error(`Couldn't save: ${errorMessage(err, 'network error')}`);
    },
    // Invalidate everything so all pages settle to server truth.
    onSettled: async () => {
      await qc.invalidateQueries();
    },
  });
}

const STATUS_DONE: Record<AppStatus, string> = {
  saved: 'Saved',
  applied: 'Marked as applied',
  interviewing: 'Moved to interviewing',
  offer: 'Moved to offer',
  rejected: 'Marked as rejected',
  not_interested: 'Marked not interested',
};

/** The reasons offered after Not interested, in the order shown. */
export const DISMISS_REASONS: [DismissReason, string][] = [
  ['too_senior', 'Too senior'],
  ['too_junior', 'Too junior'],
  ['location', 'Location'],
  ['field', 'Not my field'],
  ['company', 'This company'],
  ['pay', 'Pay'],
];

// Reasons about the job itself teach the ranker; pay says nothing a posting's text shows.
const LEARNS: DismissReason[] = ['too_senior', 'too_junior', 'location', 'field', 'company'];

/**
 * Sets a status and says so in a toast with Undo, which puts back the
 * status the job had (none included). For one-click actions on cards,
 * where a slip is easy. Not interested also asks why, in one optional tap,
 * so Wera shows fewer jobs like it.
 */
export function useStatusWithUndo() {
  const update = useUpdateApplication();
  const navigate = useNavigate();
  return (job: Pick<Job, 'id' | 'title' | 'application_status' | 'application_notes'>, status: AppStatus | null) => {
    const before = job.application_status ?? null;
    if (before === status) return;
    const undo = {
      label: 'Undo',
      run: () => update.mutate({ id: job.id, status: before, notes: job.application_notes ?? undefined, restore: status == null }),
    };
    const why =
      status === 'not_interested'
        ? {
            prompt: 'Why? Wera will show fewer like it.',
            options: DISMISS_REASONS.map(([reason, label]) => ({
              label,
              run: () =>
                update.mutate(
                  { id: job.id, status, reason },
                  {
                    onSuccess: () =>
                      toast.success(LEARNS.includes(reason) ? 'Thanks: jobs like this will rank lower.' : 'Thanks, noted.', undo),
                  },
                ),
            })),
          }
        : status === 'interviewing'
          ? {
              prompt: 'An interview coming up?',
              options: [{ label: 'Prepare for it', run: () => void navigate(`/jobs?job=${job.id}&tab=prep`) }],
            }
          : undefined;
    const done = status ? STATUS_DONE[status] : before === 'saved' ? 'Unsaved' : 'Removed from the tracker';
    update.mutate({ id: job.id, status }, { onSuccess: () => toast.success(`${done}: ${job.title}`, undo, why) });
  };
}

/** API health, with the version it runs (from /healthz). */
export function useHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: async () => {
      const res = await fetch('/healthz');
      if (!res.ok) throw new ApiError(res.status, 'unhealthy');
      const body = (await res.json().catch(() => ({}))) as { version?: string; commit?: string };
      return { version: body.version ?? 'unknown', commit: body.commit ?? '' };
    },
    refetchInterval: (query) => retryWhileDown(query) || 60_000,
    retry: 1, // one failed look is a blip, not an outage
    retryDelay: 2_000,
    staleTime: 30_000,
  });
}

/** Score one unscored job now (the user opened it); merges into the cache. */
export function useScoreJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<Job>(`/api/jobs/${id}/score`, { method: 'POST' }),
    onSuccess: (job) => {
      qc.setQueryData<JobDetail>(['job', job.id], (prev) => (prev ? { ...prev, ...job } : prev));
      void qc.invalidateQueries({ queryKey: ['today'] });
      void qc.invalidateQueries({ queryKey: ['jobs'] });
    },
  });
}

export function useSettings() {
  return useQuery({ queryKey: ['settings'], queryFn: () => api<SettingsView>('/api/settings') });
}

export function useSaveSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (s: Settings) => api<SettingsView>('/api/settings', { method: 'PUT', body: JSON.stringify(s) }),
    onSuccess: (s) => qc.setQueryData(['settings'], s),
  });
}

/** Hide (true) or unhide (false) a company's jobs. */
export function useHideCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; hidden: boolean }) =>
      api<void>(`/api/companies/${v.id}/hidden`, { method: v.hidden ? 'PUT' : 'DELETE' }),
    onSuccess: () => void qc.invalidateQueries(),
  });
}

export function useCoverLetter(jobId: number, enabled: boolean) {
  return useQuery({
    queryKey: ['cover-letter', jobId],
    queryFn: async () => {
      try {
        return await api<CoverLetter>(`/api/jobs/${jobId}/cover-letter`);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    enabled,
    staleTime: Infinity,
  });
}

/** Generate (body undefined) or save edits (body set) for a job's letter. */
export function useWriteCoverLetter(jobId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body?: string) =>
      body === undefined
        ? api<CoverLetter>(`/api/jobs/${jobId}/cover-letter`, { method: 'POST' })
        : api<CoverLetter>(`/api/jobs/${jobId}/cover-letter`, { method: 'PUT', body: JSON.stringify({ body }) }),
    onSuccess: (c) => {
      qc.setQueryData(['cover-letter', jobId], c);
      void qc.invalidateQueries({ queryKey: ['usage', 'me'] });
    },
  });
}

/** A job's interview prep; null when there is none yet. */
export function useInterviewPrep(jobId: number) {
  return useQuery({
    queryKey: ['interview-prep', jobId],
    queryFn: async () => {
      try {
        return await api<InterviewPrep>(`/api/jobs/${jobId}/interview-prep`);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    staleTime: Infinity,
  });
}

/** Write (or rewrite) a job's interview prep. */
export function useWriteInterviewPrep(jobId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => api<InterviewPrep>(`/api/jobs/${jobId}/interview-prep`, { method: 'POST' }),
    onSuccess: (p) => {
      qc.setQueryData(['interview-prep', jobId], p);
      void qc.invalidateQueries({ queryKey: ['usage', 'me'] });
    },
  });
}

/** Feedback on a practice answer to one of a job's questions. */
export function usePracticeThreads(jobId: number) {
  return useQuery({
    queryKey: ['practice-threads', jobId],
    queryFn: () => api<{ threads: PracticeThread[] }>(`/api/jobs/${jobId}/interview-prep/practice`),
    retry: false,
  });
}

export function usePracticeAnswer(jobId: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { question: string; answer: string; follow_up?: string }) =>
      api<PracticeFeedback & { thread?: PracticeThread }>(`/api/jobs/${jobId}/interview-prep/practice`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['practice-threads', jobId] });
    },
  });
}

/** Adds one verified skill to the user's profile Skills section and optionally re-scores a job. */
export function useAddProfileSkill() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (body: { skill: string; job_id?: number }) =>
      api<{ skill: string; added: boolean }>('/api/profile/skills', { method: 'POST', body: JSON.stringify(body) }),
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: ['profile'] });
      if (vars.job_id) {
        void qc.invalidateQueries({ queryKey: ['job', vars.job_id] });
        void qc.invalidateQueries({ queryKey: ['job-keywords', vars.job_id] });
      }
      void qc.invalidateQueries({ queryKey: ['jobs'] });
      void qc.invalidateQueries({ queryKey: ['today'] });
    },
  });
}

/** A job to add by hand (POST /api/jobs). */
export interface NewJob {
  url: string;
  company: string;
  title: string;
  location: string;
  work_mode: string;
  industry: string;
  description: string;
}

/** Fields the AI read from a posting's text (POST /api/ext/extract). */
export interface JobDraft {
  is_job_posting: boolean;
  company: string;
  title: string;
  location: string;
  work_mode: string;
  industry: string;
  description: string;
}

/** Adds a job to the user's lists and tracker; the server scores it and shares it with others it suits. */
export function useAddJob() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (job: NewJob) => api<JobDetail>('/api/jobs', { method: 'POST', body: JSON.stringify(job) }),
    onSuccess: (job) => {
      qc.setQueryData(['job', job.id], job);
      for (const key of ['jobs', 'today', 'tracker', 'stats']) void qc.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Reads company, title and the rest from a posting's pasted text. */
export function useReadPosting() {
  return useMutation({
    mutationFn: (v: { url: string; text: string }) =>
      api<JobDraft>('/api/ext/extract', { method: 'POST', body: JSON.stringify({ url: v.url, title: '', text: v.text }) }),
  });
}

/** Changes an application's next step, contact or archived state; fields left out stay. */
export function usePatchApplication() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: {
      id: number;
      next_step?: string;
      next_step_at?: string;
      contact?: Contact;
      clear_contact?: boolean;
      archived?: boolean;
      resume_kind?: '' | 'tailored' | 'base' | 'upload';
      letter_sent?: boolean;
    }) => {
      const { id, ...body } = v;
      return api<JobDetail>(`/api/jobs/${id}/application`, { method: 'PATCH', body: JSON.stringify(body) });
    },
    onSuccess: (job) => {
      const cur = qc.getQueryData<JobDetail>(['job', job.id]);
      if (cur) qc.setQueryData(['job', job.id], { ...cur, ...job, description: cur.description, deep: cur.deep });
    },
    onError: (err) => toast.error(`Couldn't save: ${errorMessage(err, 'network error')}`),
    onSettled: async () => {
      await qc.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'job' });
    },
  });
}

/** An application's interviews and other dated steps, soonest first. */
export function useJobEvents(id: number | null, enabled = true) {
  return useQuery({
    queryKey: ['events', id],
    queryFn: () => api<{ events: AppEvent[] }>(`/api/jobs/${id}/events`),
    enabled: id != null && enabled,
  });
}

/** The user's events over the coming days, across applications. */
export function useUpcomingEvents(days = 14) {
  return useQuery({
    queryKey: ['events', 'upcoming', days],
    queryFn: () => api<{ events: AppEvent[] }>(`/api/events?days=${days}`),
  });
}

export function useAddEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; at: string; kind: EventKind; with: string; notes?: string }) => {
      const { id, ...body } = v;
      return api<AppEvent>(`/api/jobs/${id}/events`, { method: 'POST', body: JSON.stringify(body) });
    },
    onError: (err) => toast.error(`Couldn't add it: ${errorMessage(err, 'network error')}`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

export function useDeleteEvent() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { jobId: number; id: number }) => api<void>(`/api/jobs/${v.jobId}/events/${v.id}`, { method: 'DELETE' }),
    onError: (err) => toast.error(`Couldn't delete it: ${errorMessage(err, 'network error')}`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['events'] }),
  });
}

/** The newest in-app notices and how many are unread; checked every two minutes. */
export function useNotifications() {
  return useQuery({
    queryKey: ['notifications'],
    queryFn: () => api<{ notifications: AppNotification[]; unread: number }>('/api/notifications'),
    refetchInterval: 120_000,
    staleTime: 30_000,
  });
}

/** Marks some notices read, or all of them with no ids. */
export function useReadNotifications() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (ids: number[] = []) => api<void>('/api/notifications/read', { method: 'POST', body: JSON.stringify({ ids }) }),
    onMutate: (ids: number[] = []) => {
      const cur = qc.getQueryData<{ notifications: AppNotification[]; unread: number }>(['notifications']);
      if (!cur) return;
      const now = new Date().toISOString();
      const notifications = cur.notifications.map((n) => (!n.read_at && (ids.length === 0 || ids.includes(n.id)) ? { ...n, read_at: now } : n));
      qc.setQueryData(['notifications'], { notifications, unread: notifications.filter((n) => !n.read_at).length });
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['notifications'] }),
  });
}

/** The user's saved Jobs searches, oldest first. */
export function useSavedSearches() {
  return useQuery({
    queryKey: ['searches'],
    queryFn: () => api<{ searches: SavedSearch[] }>('/api/searches'),
    staleTime: 5 * 60_000,
  });
}

export function useSaveSearch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { name: string; query: string }) => api<SavedSearch>('/api/searches', { method: 'POST', body: JSON.stringify(v) }),
    onError: (err) => toast.error(`Couldn't save the search: ${errorMessage(err, 'network error')}`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['searches'] }),
  });
}

export function useDeleteSearch() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>(`/api/searches/${id}`, { method: 'DELETE' }),
    onMutate: (id) => {
      const cur = qc.getQueryData<{ searches: SavedSearch[] }>(['searches']);
      if (cur) qc.setQueryData(['searches'], { searches: cur.searches.filter((s) => s.id !== id) });
    },
    onError: (err) => toast.error(`Couldn't delete the search: ${errorMessage(err, 'network error')}`),
    onSettled: () => qc.invalidateQueries({ queryKey: ['searches'] }),
  });
}

/** The progress summary of the user's applications. */
export function useAppAnalytics(enabled = true) {
  return useQuery({
    queryKey: ['analytics', 'applications'],
    queryFn: () => api<AppAnalytics>(`/api/analytics/applications?tz=${encodeURIComponent(TZ)}`),
    enabled,
  });
}

/** A company's page: its matches, open roles, sponsorship and H-1B history. */
export function useCompanyPage(id: number) {
  const qc = useQueryClient();
  return useQuery({
    queryKey: ['company', id],
    queryFn: async () => {
      const page = await api<CompanyPageData>(`/api/companies/${id}`);
      // The H-1B panel reads its own query: seed it from the page, so it needs no second request.
      if (page.h1b) qc.setQueryData(['h1b', `/api/sponsorship/${id}/h1b`], page.h1b);
      return page;
    },
  });
}

/** Follows or unfollows a company. */
export function useFollowCompany() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { id: number; follow: boolean }) => api<void>(`/api/companies/${v.id}/follow`, { method: v.follow ? 'PUT' : 'DELETE' }),
    onMutate: (v) => {
      const cur = qc.getQueryData<CompanyPageData>(['company', v.id]);
      if (cur) qc.setQueryData(['company', v.id], { ...cur, followed: v.follow });
    },
    onError: (err) => toast.error(`Couldn't save: ${errorMessage(err, 'network error')}`),
    onSettled: (_d, _e, v) => qc.invalidateQueries({ queryKey: ['company', v.id] }),
  });
}

export type EmailKind = 'follow_up' | 'thank_you' | 'referral_request' | 'offer_reply';

/** Drafts an email about a tracked job; nothing is stored or sent. */
export function useEmailDraft() {
  return useMutation({
    mutationFn: (v: { id: number; kind: EmailKind; request?: string }) =>
      api<{ subject: string; body: string; needs: string }>(`/api/jobs/${v.id}/email-draft`, {
        method: 'POST',
        body: JSON.stringify({ kind: v.kind, request: v.request ?? '' }),
      }),
  });
}

/** Web Push: the server's key (empty when not set up) and the user's devices (#193). */
export interface PushInfo {
  vapid_public_key: string;
  subscriptions: { id: number; endpoint: string; device: string }[];
}

export function usePushInfo() {
  return useQuery({ queryKey: ['push'], queryFn: () => api<PushInfo>('/api/push') });
}

/** Saves this device's push subscription, or removes one by its endpoint. */
export function usePushDevice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { subscribe: PushSubscriptionJSON; device: string } | { unsubscribe: string }) =>
      'subscribe' in v
        ? api<void>('/api/push/subscribe', { method: 'POST', body: JSON.stringify({ ...v.subscribe, device: v.device }) })
        : api<void>('/api/push/subscribe', { method: 'DELETE', body: JSON.stringify({ endpoint: v.unsubscribe }) }),
    onSettled: () => qc.invalidateQueries({ queryKey: ['push'] }),
  });
}
