import { STAGGER_MAX_MS } from '../lib/styles';
import { Ban, Bookmark, BookmarkCheck, ExternalLink } from 'lucide-react';
import { ScoreRing } from './ScoreRing';
import { Link } from 'react-router-dom';
import { CompanyLogo } from './CompanyLogo';
import { Badge } from './Badge';
import { MatchLine } from './FitEvidence';
import { AutofilledBadge, CategoryChips, EarlyBadge, OldPostingBadge, PostedAge, StatusPill } from './JobBadges';
import { jobMeta, payText, prettyReason, toYou, verdictLabel, verdictOf } from '../lib/format';
import type { AppStatus, Job } from '../api/types';

/** The small bordered buttons on cards. */
export const CHIP_BUTTON =
  'relative z-10 inline-flex items-center gap-1 rounded-lg border border-border bg-surface-2 px-2 py-1 text-[11px] font-medium transition-colors duration-150';

/**
 * A job in a list. The title is the card's button: it stretches over the
 * whole card, so a click anywhere opens the job, while the links and
 * buttons on it sit above it and stay their own controls.
 */
export function JobCard({
  job,
  index = 0,
  onOpen,
  onQuickStatus,
  quickActions = true,
  checked,
  onCheck,
}: {
  job: Job;
  /** Picked for a bulk action; with onCheck, the card gets a checkbox. */
  checked?: boolean;
  onCheck?: () => void;
  /** Position in the grid; drives the staggered entrance delay. */
  index?: number;
  onOpen: (id: number) => void;
  onQuickStatus?: (job: Job, status: AppStatus | null) => void;
  quickActions?: boolean;
}) {
  // Separate stated pay into its own scannable chip instead of burying it in the dot line.
  const pay = payText(job, true);
  const meta = jobMeta({ ...job, pay_min: null, pay_max: null });
  const saved = job.application_status === 'saved';

  return (
    <article
      className="group anim-rise relative min-w-0 cursor-pointer rounded-card border border-border bg-surface p-4 transition-colors duration-150 hover:border-accent/40 has-[h3_button:focus-visible]:ring-2 has-[h3_button:focus-visible]:ring-accent sm:p-5"
      style={{ animationDelay: `${Math.min(index * 40, STAGGER_MAX_MS)}ms` }}
    >
      <div className="flex items-start gap-4">
        <div className="flex shrink-0 flex-col items-center gap-1">
          <ScoreRing score={job.fit_score} estimate={job.estimated_score} ai={job.estimate_ai} />
          {job.fit_score != null && <span className="text-[10px] font-medium text-faint">{verdictLabel[verdictOf(job.fit_score)].replace(' fit', '')}</span>}
          {onCheck && (
            <input
              type="checkbox"
              checked={!!checked}
              onChange={onCheck}
              aria-label={`Select ${job.title} at ${job.company}`}
              className="relative z-10 mt-1 size-4 cursor-pointer accent-accent"
            />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {/* Long titles wrap to two lines, then end in an ellipsis. The
                  clamp sits on a span inside the button: a button is always
                  inline-block, so a clamp or truncate outside it cut the
                  title off mid-letter. */}
              <h3 className="text-[15px] leading-snug font-semibold tracking-[-0.01em] text-text transition-colors group-hover:text-accent">
                <button
                  type="button"
                  onClick={() => onOpen(job.id)}
                  aria-label={`${job.title} at ${job.company}`}
                  className="stretched block w-full text-left outline-none"
                >
                  <span className="line-clamp-2 break-words">{job.title}</span>
                </button>
              </h3>
              <div className="mt-1 flex min-w-0 items-center gap-2 text-xs text-muted">
                <CompanyLogo name={job.company} url={job.logo_url} size="md" />
                <Link
                  to={`/companies/${job.company_id}`}
                  className="relative z-10 truncate font-medium hover:text-accent hover:underline"
                >
                  {job.company}
                </Link>
              </div>
            </div>
            <span className="flex shrink-0 flex-col items-end gap-1">
              <StatusPill value={job.application_status} />
              <AutofilledBadge at={job.autofilled_at} />
            </span>
          </div>
          <div className="mt-2.5 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
            {/* The age keeps the same " · " spacing as the rest of the line. */}
            <span className="flex min-w-0 items-center gap-1">
              <span className="min-w-0 truncate">{meta || '—'}</span>
              <span className="shrink-0 text-faint">
                · <PostedAge job={job} />
              </span>
            </span>
            {pay && (
              <span className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-text">
                {pay}
              </span>
            )}
            <EarlyBadge job={job} />
            <OldPostingBadge job={job} />
            {job.also_in && job.also_in.length > 0 && (
              <span
                className="shrink-0 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] font-medium text-muted"
                title={`Also in ${job.also_in.join(', ')}`}
              >
                +{job.also_in.length} {job.also_in.length === 1 ? 'city' : 'cities'}
              </span>
            )}
            {job.sponsorship === 'yes' && (
              <Badge variant="good" className="shrink-0">
                Sponsors visas
              </Badge>
            )}
          </div>
          {job.stage === 'excluded' && job.exclude_reason ? (
            <p className="mt-2 line-clamp-2 text-[13px] leading-relaxed text-bad">
              Not a match: {prettyReason(job.exclude_reason)}
              {job.exclude_evidence ? ` (${job.exclude_evidence})` : ''}
            </p>
          ) : (
            <MatchLine job={job} fallback={job.reason ? toYou(job.reason) : null} className="mt-2.5" />
          )}
          <div className="mt-2.5 flex min-h-6 flex-wrap items-end justify-between gap-2">
            <CategoryChips cats={job.matched_categories} />
            {quickActions && (
              <div className="ml-auto flex shrink-0 items-center gap-1 opacity-0 transition-opacity duration-150 group-focus-within:opacity-100 group-hover:opacity-100 max-lg:opacity-100">
                <a
                  href={job.url}
                  data-wera-job={job.id}
                  target="_blank"
                  rel="noreferrer"
                  className={`${CHIP_BUTTON} text-text hover:border-accent/40 hover:text-accent`}
                >
                  <ExternalLink className="size-3" /> Open
                </a>
                <button
                  type="button"
                  onClick={() => onQuickStatus?.(job, saved ? null : 'saved')}
                  aria-pressed={saved}
                  aria-label={saved ? 'Unsave job' : 'Save job'}
                  title={saved ? 'Saved. Click to unsave.' : undefined}
                  className={`${CHIP_BUTTON} hover:border-accent/40 hover:text-accent ${saved ? 'border-accent/30 text-accent' : 'text-text'}`}
                >
                  {saved ? <BookmarkCheck className="size-3" /> : <Bookmark className="size-3" />} {saved ? 'Saved' : 'Save'}
                </button>
                <button
                  type="button"
                  onClick={() => onQuickStatus?.(job, 'not_interested')}
                  aria-label="Mark not interested"
                  title="Not interested"
                  className={`${CHIP_BUTTON} text-muted hover:border-bad/40 hover:text-bad`}
                >
                  <Ban className="size-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}
