// The report at the end of a debugging attempt (#351): what was fixed and
// when, what broke, how the hints were used, and each bug's cause and
// reference fix next to the user's notes.
import clsx from 'clsx';
import { Check, X } from 'lucide-react';
import type { DebugAttempt, DebugReportBug } from '../../api/debug';
import { StatTile } from '../StatTile';

function FixDiff({ bug }: { bug: DebugReportBug }) {
  return (
    <div className="mt-2 space-y-2">
      {bug.fix.map((e, i) => (
        <div key={i} className="overflow-hidden rounded-lg border border-border">
          <div className="border-b border-border bg-surface-2 px-3 py-1 font-mono text-[11px] text-muted">{e.file}</div>
          <pre className="overflow-x-auto font-mono text-[12px] leading-5">
            {e.old.split('\n').map((l, j) => (
              <div key={`o${j}`} className="bg-bad/8 px-3 text-bad">
                <span aria-hidden="true">- </span>
                <span className="sr-only">removed: </span>
                {l}
              </div>
            ))}
            {e.new.split('\n').map((l, j) => (
              <div key={`n${j}`} className="bg-good/8 px-3 text-good">
                <span aria-hidden="true">+ </span>
                <span className="sr-only">added: </span>
                {l}
              </div>
            ))}
          </pre>
        </div>
      ))}
    </div>
  );
}

export function DebugReportView({ attempt }: { attempt: DebugAttempt }) {
  const r = attempt.report;
  if (!r) return null;
  return (
    <div className="mx-auto max-w-4xl space-y-6 pb-10">
      <header>
        <p className="text-xs font-medium text-faint">
          {attempt.project.title} · {attempt.stack.label}
        </p>
        <h1 className="mt-1 text-[28px] leading-tight font-semibold">
          {r.fixed} of {r.total} bugs fixed
        </h1>
        <p className="mt-1 text-sm text-muted">
          In {r.minutes_used} minutes, with {r.runs} test {r.runs === 1 ? 'run' : 'runs'}.
          {r.run_failed && ' The final run could not run, so this rests on your last run before Submit.'}
        </p>
      </header>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatTile label="Hidden tests" value={`${r.hidden_passed}/${r.hidden_total}`} sub="run at Submit, never shown" />
        <StatTile label="Lines changed" value={r.lines_changed} sub={r.lines_changed <= 20 ? 'small, targeted fixes' : 'smaller fixes are easier to review'} />
        <StatTile label="Hints" value={`${r.hint_points}/${attempt.hint_budget}`} sub={`${r.hints_taken} hints, ${r.questions} questions`} />
        <StatTile label="Checked after a hint" value={`${r.verified}/${r.hints_taken}`} sub="ran the tests before moving on" />
      </div>

      {r.regressions.length > 0 && (
        <p role="alert" className="rounded-card border border-bad/30 bg-bad/5 px-4 py-3 text-sm text-text">
          Something that worked before broke: {r.regressions.length === 1 ? 'one regression test fails' : `${r.regressions.length} regression tests fail`}. In a real
          release this is often worse than the bug you were fixing.
        </p>
      )}

      <section aria-label="Bugs" className="space-y-3">
        {r.bugs.map((b) => (
          <article key={b.id} className="rounded-card border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className={clsx('flex size-6 items-center justify-center rounded-full', b.fixed ? 'bg-good/15 text-good' : 'bg-bad/10 text-bad')}>
                {b.fixed ? <Check className="size-3.5" aria-label="Fixed" /> : <X className="size-3.5" aria-label="Not fixed" />}
              </span>
              <h2 className="text-sm font-semibold text-text">{b.title}</h2>
              <span className="rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted capitalize">{b.difficulty}</span>
              <span className="ml-auto text-[11px] text-faint">
                {b.fixed && b.fixed_at_min != null ? `fixed at minute ${b.fixed_at_min}` : b.fixed ? 'fixed' : 'not fixed'}
                {b.hint_level > 0 && ` · hint level ${b.hint_level} of 3`}
              </span>
            </div>
            <p className="mt-2 text-[13px] leading-relaxed text-muted">{b.cause}</p>
            <details className="mt-1">
              <summary className="cursor-pointer text-xs font-medium text-accent">The reference fix</summary>
              <FixDiff bug={b} />
            </details>
          </article>
        ))}
      </section>

      <section aria-label="Your changes" className="rounded-card border border-border bg-surface p-4">
        <h2 className="text-sm font-semibold">Your changes</h2>
        {r.changes.length ? (
          <ul className="mt-2 space-y-1 text-[13px]">
            {r.changes.map((c) => (
              <li key={c.file} className="flex justify-between gap-3">
                <span className="truncate font-mono text-xs">{c.file}</span>
                <span className="text-muted">{c.added ? `new file, ${c.changed} lines` : `${c.changed} lines`}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-1 text-[13px] text-muted">No changes.</p>
        )}
        {r.notes && (
          <>
            <h3 className="mt-4 text-xs font-semibold text-muted">What you wrote down</h3>
            <p className="mt-1 text-[13px] leading-relaxed whitespace-pre-wrap text-text">{r.notes}</p>
          </>
        )}
      </section>
    </div>
  );
}
