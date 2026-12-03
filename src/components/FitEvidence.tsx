// What a match rests on, shown as things the user can check (#374): the
// posting's keywords they have and lack, and each requirement the posting
// states set against what their profile says. It replaced the model's own
// 0-10 ratings drawn as bars, which said "Strong" or "Partly" with nothing to
// check them against.
import clsx from 'clsx';
import { AlertTriangle, Check, Circle, LoaderCircle, Plus, X } from 'lucide-react';
import { errorMessage } from '../api/client';
import { useAddProfileSkill } from '../api/hooks';
import { useProfile } from '../api/profile';
import type { Job } from '../api/types';
import { requirements, type CheckTone, type Requirement } from '../lib/requirements';
import { toast } from '../lib/toast';
import { Badge } from './Badge';

const TONE: Record<CheckTone, { icon: typeof Check; cls: string; word: string }> = {
  ok: { icon: Check, cls: 'text-good', word: 'Meets it' },
  warn: { icon: AlertTriangle, cls: 'text-warn', word: 'Check this' },
  bad: { icon: X, cls: 'text-bad', word: 'Does not meet it' },
  info: { icon: Circle, cls: 'text-faint', word: 'Not in your profile' },
};

function Checklist({ rows }: { rows: Requirement[] }) {
  if (!rows.length) return null;
  return (
    <ul aria-label="What the posting asks for" className="mt-4 divide-y divide-border rounded-lg border border-border">
      {rows.map((r) => {
        const t = TONE[r.tone];
        return (
          <li key={r.label} className="grid grid-cols-[1rem_5.5rem_1fr] items-start gap-2 px-3 py-2 text-xs">
            <t.icon className={clsx('mt-0.5 size-3.5', t.cls, r.tone === 'info' && 'size-2.5 translate-x-0.5 translate-y-0.5')} aria-label={t.word} />
            <span className="text-muted">{r.label}</span>
            <span className="min-w-0">
              <span className="font-medium text-text">{r.posting}</span>
              {r.you && <span className="text-muted"> · You: {r.you}</span>}
              {r.quote && <span className="mt-0.5 block text-faint">“{r.quote}”</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

function Keywords({ jobId, matched, missing }: { jobId: number; matched: string[]; missing: string[] }) {
  const addSkill = useAddProfileSkill();
  const total = matched.length + missing.length;
  if (!total) return null;
  return (
    <div className="mt-4">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-xs font-semibold text-text">
          {matched.length} of {total} keywords on your profile
        </span>
        {missing.length > 0 && <span className="text-[10px] text-faint">Click one you have to add it</span>}
      </div>
      {matched.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5" aria-label="Keywords you have">
          {matched.map((s) => (
            <Badge key={s} variant="good">
              <Check className="size-3" aria-hidden="true" />
              {s}
            </Badge>
          ))}
        </div>
      )}
      {missing.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5" aria-label="Keywords you're missing">
          {missing.map((s) => {
            const busy = addSkill.isPending && addSkill.variables?.skill === s;
            return (
              <button
                key={s}
                type="button"
                disabled={addSkill.isPending}
                title={`I have ${s}: add to profile & re-score`}
                // The posting's highlight of this skill brings the reader here.
                data-missing-skill={s.trim().toLowerCase()}
                onClick={() =>
                  addSkill.mutate(
                    { skill: s, job_id: jobId },
                    {
                      onSuccess: () => toast.success(`Added ${s} to your profile and refreshed score.`),
                      onError: (e: unknown) => toast.error(errorMessage(e, `Could not add ${s}`)),
                    },
                  )
                }
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-border bg-surface-2 px-2 py-0.5 text-[11px] leading-4 font-medium whitespace-nowrap text-muted transition-colors hover:border-accent/50 hover:text-text disabled:opacity-50"
              >
                {busy ? <LoaderCircle className="size-3 animate-spin text-accent" /> : <Plus className="size-3 text-accent" />}
                {s}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** The keywords and the requirement checklist under the score. */
export function FitEvidence({ job }: { job: Job }) {
  const profile = useProfile().data;
  return (
    <div aria-label="What the score rests on">
      <Keywords jobId={job.id} matched={job.skills_matched ?? []} missing={job.skills_missing ?? []} />
      <Checklist rows={requirements(job, profile)} />
    </div>
  );
}

/**
 * The one-line version for cards (#375): how many of the posting's keywords
 * the user has, the first few by name, and the one requirement most worth a
 * look. It replaced two lines of AI prose cut off mid-sentence.
 */
export function MatchLine({ job, fallback, className }: { job: Job; fallback?: string | null; className?: string }) {
  const profile = useProfile().data;
  const matched = job.skills_matched ?? [];
  const total = matched.length + (job.skills_missing?.length ?? 0);
  const concern = requirements(job, profile).find((r) => r.tone === 'bad') ?? requirements(job, profile).find((r) => r.tone === 'warn');
  if (!total && !concern) {
    return fallback ? <p className={clsx('line-clamp-2 text-[13px] leading-relaxed text-muted', className)}>{fallback}</p> : null;
  }
  return (
    <div className={clsx('flex min-w-0 flex-wrap items-center gap-1.5 text-xs', className)}>
      {total > 0 && (
        <span className="font-medium whitespace-nowrap text-text">
          {matched.length}/{total} keywords
        </span>
      )}
      {matched.slice(0, 3).map((s) => (
        // A long keyword ("gradient-boosted decision trees (LightGBM/...)") is cut, with the whole in the tooltip.
        <span key={s} title={s} className="max-w-48">
          <Badge variant="good" className="max-w-full">
            <span className="truncate">{s}</span>
          </Badge>
        </span>
      ))}
      {matched.length > 3 && <span className="text-[11px] whitespace-nowrap text-faint">+{matched.length - 3}</span>}
      {concern && (
        <span className={clsx('inline-flex items-center gap-1 text-[11px] whitespace-nowrap', TONE[concern.tone].cls)}>
          <AlertTriangle className="size-3" aria-hidden="true" />
          {concern.label}: {concern.posting}
        </span>
      )}
    </div>
  );
}
