// The "Debug a codebase" tab of Interview prep (#351): the projects, a stack
// to pick for each, and the user's attempts.
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowRight, Bug, Clock, LoaderCircle } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { useDebugProjects, useStartDebug, type DebugProject } from '../../api/debug';
import { relTime } from '../../lib/format';
import { toast } from '../../lib/toast';

function ProjectCard({ p, open }: { p: DebugProject; open: { id: number; stack: string }[] }) {
  const [stack, setStack] = useState(p.stacks[0]?.id ?? '');
  const start = useStartDebug();
  const navigate = useNavigate();
  const resume = open.find((o) => o.stack === stack);
  return (
    <li className="rounded-card border border-border bg-surface p-4">
      <div className="flex flex-wrap items-start gap-3">
        <span className="rounded-full bg-accent/10 p-2 text-accent"><Bug className="size-4" /></span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-text">{p.title}</h3>
          <p className="mt-0.5 text-[13px] text-muted">{p.summary}</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-faint">
            <Clock className="size-3" /> {p.minutes} minutes · {p.bugs} bugs · tests included
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label={`Stack for ${p.title}`} className="inline-flex rounded-lg border border-border bg-surface-2 p-0.5">
          {p.stacks.map((s) => (
            <button
              key={s.id}
              type="button"
              role="radio"
              aria-checked={stack === s.id}
              onClick={() => setStack(s.id)}
              className={clsx('rounded-md px-2.5 py-1 text-xs font-medium', stack === s.id ? 'bg-surface text-text shadow-card' : 'text-muted hover:text-text')}
            >
              {s.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          disabled={start.isPending}
          onClick={() =>
            resume
              ? void navigate(`/interview/debug/${resume.id}`)
              : start.mutate({ project: p.id, stack }, {
                  onSuccess: (a) => void navigate(`/interview/debug/${a.id}`),
                  onError: (e) => toast.error(errorMessage(e, 'Could not start')),
                })
          }
          className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg hover:bg-accent/85 disabled:opacity-60"
        >
          {start.isPending ? <LoaderCircle className="size-3.5 animate-spin" /> : <ArrowRight className="size-3.5" />}
          {resume ? 'Resume' : `Start: ${p.minutes} min`}
        </button>
      </div>
    </li>
  );
}

export function DebugList() {
  const q = useDebugProjects();
  const navigate = useNavigate();
  if (q.isLoading) return <div className="skeleton h-56 w-full rounded-card" />;
  if (q.isError || !q.data) return <p role="alert" className="text-sm text-bad">{errorMessage(q.error, 'Could not load the projects')}</p>;
  const { projects, attempts, runner } = q.data;
  const done = attempts.filter((a) => a.submitted_at);
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted">
        A small app with six bugs, a ticket from support, and {projects[0]?.minutes ?? 60} minutes to make the tests pass. Like the debugging rounds at
        Amazon and other companies: an assistant can explain and hint, but it won't write the fix.
      </p>
      {!runner && <p className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">Running tests is not set up on this server yet.</p>}
      <ul aria-label="Projects" className="space-y-3">
        {projects.map((p) => (
          <ProjectCard key={p.id} p={p} open={attempts.filter((a) => a.project === p.id && !a.submitted_at)} />
        ))}
      </ul>
      {done.length > 0 && (
        <section aria-label="Your attempts">
          <h3 className="mb-2 text-xs font-semibold text-muted">Your attempts</h3>
          <ul className="divide-y divide-border rounded-card border border-border bg-surface">
            {done.map((a) => {
              const p = projects.find((x) => x.id === a.project);
              return (
                <li key={a.id}>
                  <button type="button" onClick={() => void navigate(`/interview/debug/${a.id}`)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-[13px] hover:bg-surface-2/60">
                    <span className="min-w-0 flex-1 truncate text-text">
                      {p?.title ?? a.project} · {p?.stacks.find((s) => s.id === a.stack)?.label ?? a.stack}
                    </span>
                    <span className="text-muted">{a.fixed != null ? `${a.fixed}/${p?.bugs ?? 6} fixed` : 'submitted'}</span>
                    <span className="text-[11px] text-faint">{relTime(a.submitted_at)}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
