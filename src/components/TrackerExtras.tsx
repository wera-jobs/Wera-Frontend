// The tracker's views beyond the board: what's coming up, a list of every
// application, and the archive.
import { useState } from 'react';
import { ArrowUpDown, CalendarClock } from 'lucide-react';
import clsx from 'clsx';
import { useQueries } from '@tanstack/react-query';
import { jobsQuery, useJobs, useUpcomingEvents } from '../api/hooks';
import type { AppStatus, Job } from '../api/types';
import { eventKindLabel, resumeText, whenText } from '../lib/events';
import { payText, relTime, verdictColor, verdictOf } from '../lib/format';
import { StatusSelect } from './StatusSelect';
import { StatusPill } from './JobBadges';
import { CompanyLogo } from './CompanyLogo';
import { errorMessage } from '../api/client';
import { EmptyState, ErrorState, Skeleton } from './States';

/** The next step on a card or row: what, and when, overdue in red. */
export function NextStep({ job, className }: { job: Pick<Job, 'next_step' | 'next_step_at'>; className?: string }) {
  const [now] = useState(() => Date.now());
  if (!job.next_step && !job.next_step_at) return null;
  const due = job.next_step_at ? new Date(job.next_step_at).getTime() : null;
  const late = due != null && due < now;
  const text = `Next: ${job.next_step || 'Next step'}${job.next_step_at ? ` · ${late ? 'was due ' : ''}${whenText(job.next_step_at, false)}` : ''}`;
  return (
    // One line, cut with an ellipsis; the full step is in the tooltip (#377).
    <div title={text} className={clsx('truncate text-[11px]', late ? 'text-bad' : 'text-muted', className)}>
      <span className="font-medium">Next:</span> {job.next_step || 'Next step'}
      {job.next_step_at && <span>{` · ${late ? 'was due ' : ''}${whenText(job.next_step_at, false)}`}</span>}
    </div>
  );
}

/** Interviews and other dated steps over the next two weeks, soonest first. */
export function Upcoming({ onOpen }: { onOpen: (id: number) => void }) {
  const { data } = useUpcomingEvents(14);
  const events = data?.events ?? [];
  if (events.length === 0) return null;
  return (
    <section aria-label="Coming up" className="flex items-start gap-3 rounded-card border border-border bg-surface p-3">
      <CalendarClock className="mt-0.5 size-4 shrink-0 text-accent" />
      <div className="flex min-w-0 flex-1 flex-wrap gap-2">
        {events.slice(0, 6).map((ev) => (
          <button
            key={ev.id}
            type="button"
            onClick={() => onOpen(ev.job_id)}
            className="min-w-0 rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-left text-xs transition-colors hover:border-accent/40"
          >
            <span className="font-medium text-text">{eventKindLabel(ev.kind)}</span>
            <span className="text-muted">{` · ${ev.company} · ${whenText(ev.at)}`}</span>
          </button>
        ))}
        {events.length > 6 && <span className="self-center text-xs text-faint">and {events.length - 6} more</span>}
      </div>
    </section>
  );
}

const STATUS_ORDER: AppStatus[] = ['offer', 'interviewing', 'applied', 'saved', 'rejected', 'not_interested'];

/**
 * Every application in one table: due next steps first, then by stage.
 * Shares each column's query with the board, so switching views loads
 * nothing new.
 */
export function TrackerList({
  statuses,
  matches,
  onOpen,
  onStatus,
}: {
  statuses: AppStatus[];
  matches: (job: Job) => boolean;
  onOpen: (id: number) => void;
  onStatus: (id: number, status: AppStatus | null) => void;
}) {
  // The column list changes length ("Show not interested"), so one
  // useQueries call, never a hook per status.
  const results = useQueries({ queries: statuses.map((status) => jobsQuery({ status, limit: 100, sort: 'newest' })) });
  if (results.some((r) => r.isLoading)) return <Skeleton className="h-40 w-full" />;
  // A stage that failed to load is not an empty stage.
  const failed = results.filter((r) => r.isError && !r.data);
  if (failed.length) return <ErrorState message={errorMessage(failed[0].error)} onRetry={() => failed.forEach((r) => void r.refetch())} />;
  const due = (j: Job) => (j.next_step_at ? new Date(j.next_step_at).getTime() : Infinity);
  const jobs = results
    .flatMap((r) => r.data?.jobs ?? [])
    .filter(matches)
    .sort(
      (a, b) =>
        due(a) - due(b) ||
        STATUS_ORDER.indexOf(a.application_status ?? 'saved') - STATUS_ORDER.indexOf(b.application_status ?? 'saved'),
    );
  return <Rows jobs={jobs} empty="No applications match." onOpen={onOpen} onStatus={onStatus} />;
}

/** Archived applications: off the board, history kept; restore from the job view. */
export function ArchivedList({
  matches,
  onOpen,
  onStatus,
}: {
  matches: (job: Job) => boolean;
  onOpen: (id: number) => void;
  onStatus: (id: number, status: AppStatus | null) => void;
}) {
  const { data, isLoading, isError, error, refetch } = useJobs({ archived: 1, limit: 200, sort: 'newest' });
  if (isLoading) return <Skeleton className="h-40 w-full" />;
  if (isError && !data) return <ErrorState message={errorMessage(error)} onRetry={() => void refetch()} />;
  const jobs = (data?.jobs ?? []).filter(matches);
  return <Rows jobs={jobs} empty="Nothing archived. Archive an application from its job view to clear it off the board." onOpen={onOpen} onStatus={onStatus} />;
}

/** Pay as a yearly figure for sorting (2,080 working hours a year); -1 when the posting states none. */
function yearlyPay(j: Job): number {
  if (j.pay_min == null) return -1;
  const mid = (j.pay_min + (j.pay_max ?? j.pay_min)) / 2;
  return j.pay_period === 'hour' ? mid * 2080 : mid;
}

/** When the next step is due; steps without a date after every dated one. */
const NO_DATE = Number.MAX_SAFE_INTEGER;
const dueAt = (j: Job) => (j.next_step_at ? new Date(j.next_step_at).getTime() : NO_DATE);

type SortKey = 'default' | 'role' | 'status' | 'score' | 'pay' | 'due' | 'found';

function SortBtn({ k, label, active, onSort }: { k: SortKey; label: string; active: boolean; onSort: (k: SortKey) => void }) {
  return (
    <button
      type="button"
      onClick={() => onSort(k)}
      className={clsx('inline-flex items-center gap-1 hover:text-text', active && 'text-accent')}
    >
      {label} <ArrowUpDown className="size-3 opacity-60" />
    </button>
  );
}

function Rows({ jobs, empty, onOpen, onStatus }: { jobs: Job[]; empty: string; onOpen: (id: number) => void; onStatus: (id: number, status: AppStatus | null) => void }) {
  const [sort, setSort] = useState<SortKey>('default');
  const [desc, setDesc] = useState(false);

  if (jobs.length === 0) return <EmptyState title={empty} />;

  const toggleSort = (key: SortKey) => {
    if (sort === key) setDesc((d) => !d);
    else {
      setSort(key);
      setDesc(key === 'score' || key === 'pay' || key === 'found');
    }
  };

  const sorted = sort === 'default' ? jobs : [...jobs].sort((a, b) => {
    let cmp = 0;
    if (sort === 'role') cmp = `${a.company} ${a.title}`.localeCompare(`${b.company} ${b.title}`);
    else if (sort === 'status') cmp = STATUS_ORDER.indexOf(a.application_status ?? 'saved') - STATUS_ORDER.indexOf(b.application_status ?? 'saved');
    else if (sort === 'score') cmp = (a.fit_score ?? -1) - (b.fit_score ?? -1);
    else if (sort === 'pay') cmp = yearlyPay(a) - yearlyPay(b);
    else if (sort === 'due') {
      // Steps with no date sort last whichever way the column runs.
      const [da, db] = [dueAt(a), dueAt(b)];
      if (da === db || da === NO_DATE || db === NO_DATE) return da === db ? 0 : da === NO_DATE ? 1 : -1;
      cmp = da - db;
    }
    else if (sort === 'found') cmp = new Date(a.first_seen_at).getTime() - new Date(b.first_seen_at).getTime();
    return desc ? -cmp : cmp;
  });

  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface">
      <table className="w-full table-fixed text-left text-xs">
        <thead className="border-b border-border text-[11px] text-faint">
          <tr>
            <th scope="col" className="px-3 py-2 font-medium"><SortBtn k="role" label="Role" active={sort === 'role'} onSort={toggleSort} /></th>
            <th scope="col" className="hidden w-16 px-3 py-2 font-medium sm:table-cell"><SortBtn k="score" label="Fit" active={sort === 'score'} onSort={toggleSort} /></th>
            <th scope="col" className="hidden w-40 px-3 py-2 font-medium sm:table-cell"><SortBtn k="status" label="Status" active={sort === 'status'} onSort={toggleSort} /></th>
            <th scope="col" className="hidden w-24 px-3 py-2 font-medium lg:table-cell"><SortBtn k="pay" label="Pay" active={sort === 'pay'} onSort={toggleSort} /></th>
            <th scope="col" className="hidden px-3 py-2 font-medium md:table-cell"><SortBtn k="due" label="Next step" active={sort === 'due'} onSort={toggleSort} /></th>
            <th scope="col" className="hidden w-28 px-3 py-2 font-medium lg:table-cell"><SortBtn k="found" label="Found" active={sort === 'found'} onSort={toggleSort} /></th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((job) => (
            <tr key={job.id} className="border-b border-border last:border-0 hover:bg-surface-2/60">
              <td className="px-3 py-2">
                <button type="button" onClick={() => onOpen(job.id)} className="block w-full min-w-0 text-left">
                  <span className="block truncate font-medium text-text">{job.title}</span>
                  <span className="mt-0.5 flex min-w-0 items-center gap-1.5 text-muted">
                    <CompanyLogo name={job.company} url={job.logo_url} />
                    <span className="truncate">{job.company}</span>
                  </span>
                </button>
                {/* Phones have no Status column: the stage shows here instead. */}
                <span className="mt-1 block sm:hidden"><StatusPill value={job.application_status} /></span>
                <NextStep job={job} className="md:hidden" />
                {resumeText(job.resume_used) && <span className="block truncate text-[11px] text-faint">{resumeText(job.resume_used)}</span>}
              </td>
              <td className={clsx('hidden px-3 py-2 font-mono font-semibold sm:table-cell', verdictColor[verdictOf(job.fit_score)])}>
                {job.fit_score ?? '—'}
              </td>
              <td className="hidden px-3 py-2 sm:table-cell">
                <StatusSelect value={job.application_status} onChange={(s) => onStatus(job.id, s)} label={`Status for ${job.title}`} />
              </td>
              <td className="hidden truncate px-3 py-2 text-muted lg:table-cell">{payText(job, true) || '—'}</td>
              <td className="hidden px-3 py-2 md:table-cell">
                <NextStep job={job} />
              </td>
              <td className="hidden px-3 py-2 text-faint lg:table-cell">{relTime(job.first_seen_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
