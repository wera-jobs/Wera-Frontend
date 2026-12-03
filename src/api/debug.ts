// The "debug a codebase" interview practice (#351): a small app with planted
// bugs, 60 minutes, tests to turn green, and hints that never write the fix.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from './client';

export interface DebugStack {
  id: string;
  label: string;
}

export interface DebugProject {
  id: string;
  title: string;
  summary: string;
  minutes: number;
  bugs: number;
  stacks: DebugStack[];
}

export interface DebugAttemptSummary {
  id: number;
  project: string;
  stack: string;
  started_at: string;
  submitted_at: string | null;
  fixed: number | null;
}

export interface DebugHint {
  bug: string;
  level: number;
  text: string;
}

export interface DebugChat {
  question: string;
  answer: string;
  at: string;
}

export interface DebugEdit {
  file: string;
  old: string;
  new: string;
}

export interface DebugReportBug {
  id: string;
  title: string;
  difficulty: string;
  fixed: boolean;
  fixed_at_min: number | null;
  hint_level: number;
  cause: string;
  fix: DebugEdit[];
}

export interface DebugReport {
  fixed: number;
  total: number;
  bugs: DebugReportBug[];
  hidden_passed: number;
  hidden_total: number;
  regressions: string[];
  changes: { file: string; changed: number; added?: boolean }[];
  lines_changed: number;
  runs: number;
  minutes_used: number;
  hint_points: number;
  hints_taken: number;
  questions: number;
  verified: number;
  notes: string;
  run_failed?: boolean;
}

export interface DebugAttempt {
  id: number;
  project: DebugProject;
  brief: { from: string; subject: string; body: string };
  complaints: { id: string; title: string; difficulty: string }[];
  stack: DebugStack;
  files: Record<string, string>;
  locked: string[];
  started_at: string;
  deadline: string;
  /** The server's clock when it answered: the timer counts against it. */
  now: string;
  submitted_at: string | null;
  hint_points: number;
  hint_budget: number;
  hints: DebugHint[];
  chat: DebugChat[];
  runs: number;
  ai: boolean;
  report: DebugReport | null;
}

export interface DebugTest {
  name: string;
  file: string;
  passed: boolean;
  message?: string;
}

export interface DebugRun {
  tests: DebugTest[];
  passed: number;
  total: number;
  output: string;
  timed_out: boolean;
  ms: number;
}

export function useDebugProjects() {
  return useQuery({
    queryKey: ['debug', 'projects'],
    queryFn: () => api<{ projects: DebugProject[]; attempts: DebugAttemptSummary[]; runner: boolean }>('/api/interview/debug/projects'),
  });
}

export function useStartDebug() {
  return useMutation({
    mutationFn: (v: { project: string; stack: string }) =>
      api<DebugAttempt>('/api/interview/debug/attempts', { method: 'POST', body: JSON.stringify(v) }),
  });
}

export function useDebugAttempt(id: number) {
  return useQuery({
    queryKey: ['debug', 'attempt', id],
    queryFn: () => api<DebugAttempt>(`/api/interview/debug/attempts/${id}`),
    // The workspace keeps its own copy of the files: refetching would not change what is on screen.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

const base = (id: number) => `/api/interview/debug/attempts/${id}`;

export const saveDebugFiles = (id: number, files: Record<string, string>) =>
  api<void>(`${base(id)}/files`, { method: 'PUT', body: JSON.stringify({ files }) });

export const runDebugTests = (id: number, files: Record<string, string>) =>
  api<DebugRun>(`${base(id)}/run`, { method: 'POST', body: JSON.stringify({ files }) });

export const takeDebugHint = (id: number, bug: string) =>
  api<{ hint: DebugHint; hint_points: number }>(`${base(id)}/hint`, { method: 'POST', body: JSON.stringify({ bug }) });

export const askDebug = (id: number, question: string) =>
  api<{ chat: DebugChat; hint_points: number }>(`${base(id)}/ask`, { method: 'POST', body: JSON.stringify({ question }) });

export function useSubmitDebug(id: number) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: { files: Record<string, string>; notes: string }) =>
      api<DebugAttempt>(`${base(id)}/submit`, { method: 'POST', body: JSON.stringify(v) }),
    onSuccess: (a) => {
      qc.setQueryData(['debug', 'attempt', id], a);
      void qc.invalidateQueries({ queryKey: ['debug', 'projects'] });
    },
  });
}
