import type { Job } from '../api/types';

export type Verdict = 'strong' | 'good' | 'stretch' | 'poor';

export function verdictOf(score: number | null): Verdict {
  if (score == null) return 'poor';
  if (score >= 80) return 'strong';
  if (score >= 65) return 'good';
  if (score >= 45) return 'stretch';
  return 'poor';
}

// Verdict palette: the ember accent marks the best fits; everything below
// desaturates toward zinc so score color signals quality without shouting.
export const verdictHex: Record<Verdict, string> = {
  strong: 'var(--color-accent)',
  good: 'var(--color-accent-2)',
  stretch: 'var(--color-muted)',
  poor: 'var(--color-faint)',
};

export const verdictColor: Record<Verdict, string> = {
  strong: 'text-accent',
  good: 'text-accent-2',
  stretch: 'text-muted',
  poor: 'text-faint',
};

export const verdictLabel: Record<Verdict, string> = {
  strong: 'Strong fit',
  good: 'Good fit',
  stretch: 'Stretch',
  poor: 'Poor fit',
};

/** Relative time: "3h ago". Clamps future timestamps to "just now". */
export function relTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  const diff = Date.now() - new Date(iso).getTime();
  const min = Math.round(diff / 60_000);
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  const h = Math.round(min / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.round(h / 24);
  if (d < 30) return `${d}d ago`;
  return `${Math.round(d / 30)}mo ago`;
}

/** Absolute date for title tooltips, in the browser's local time zone. */
export function absTime(iso: string | null | undefined): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleString();
}

/**
 * When a posting went up: the date its job board gives, or when Wera first
 * saw it, whichever is earlier. A company Wera starts watching brings
 * postings that are months old, all first seen that day.
 */
export function listedAt(job: { posted_at?: string | null; first_seen_at: string }): string {
  const { posted_at: posted, first_seen_at: seen } = job;
  return posted && new Date(posted).getTime() < new Date(seen).getTime() ? posted : seen;
}

/** Days a posting has been up (see listedAt). */
export function daysUp(job: { posted_at?: string | null; first_seen_at: string }): number {
  return Math.floor((Date.now() - new Date(listedAt(job)).getTime()) / 86_400_000);
}

/** Minutes from now until iso, rounded down; negative means "due". */
export function minutesUntil(iso: string | null | undefined): number {
  if (!iso) return 0;
  return Math.floor((new Date(iso).getTime() - Date.now()) / 60_000);
}

/** Money with up to 4 significant digits for tiny values: $0.000341. */
export function money(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n === 0) return '$0';
  if (n >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  const s = Number(n.toPrecision(4)).toString();
  return `$${s}`;
}

/** A yearly wage, rounded: $163k, $1.2M. */
export function wage(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  return `$${Math.round(n / 1000)}k`;
}

/** "Jul 2025 – Jun 2026" for a span of dates. */
export function monthSpan(from: string | null | undefined, to: string | null | undefined): string {
  const f = (iso: string) => new Date(iso).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });
  return from && to ? `${f(from)} – ${f(to)}` : '';
}

/** Compact numbers: 712.3k, 1.2M. */
export function compact(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 999_950) return `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (abs >= 1_000) return `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}

/** Percent with one decimal: 88.7%. */
export function pct(n: number | null | undefined, digits = 1): string {
  if (n == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}

/** Run duration between started_at and finished_at: "2.4s" or "1m 12s". */
export function runDuration(started: string, finished: string | null): string {
  if (!finished) return '…';
  const sec = (new Date(finished).getTime() - new Date(started).getTime()) / 1_000;
  if (sec < 59.95) return `${sec.toFixed(1)}s`;
  const whole = Math.round(sec);
  return `${Math.floor(whole / 60)}m ${whole % 60}s`;
}

const REASONS: Record<string, string> = {
  'title:no_category': 'Not one of your roles',
  'title:senior': 'Senior title',
  'title:sr': 'Senior title',
  'title:staff': 'Staff title',
  'title:principal': 'Principal title',
  'title:lead': 'Lead title',
  'title:manager': 'Manager title',
  'title:director': 'Director title',
  'title:head_of': 'Head of … title',
  'title:vp': 'VP title',
  'title:intern': 'Internship',
  'title:internship': 'Internship',
  'title:iii': 'Level III title',
  'location:non_us': 'Non-US location',
  'sponsorship:explicit_no': 'Sponsorship explicitly refused',
  'llm:sponsorship_no': 'No sponsorship (AI read)',
  'llm:senior': 'Senior role (AI read)',
  'llm:non_us': 'Outside the US (AI read)',
};

/** Human-readable exclude reason label. */
export function prettyReason(reason: string): string {
  if (reason.startsWith('llm:years>')) return `Needs more than ${reason.slice('llm:years>'.length)} years`;
  if (REASONS[reason]) return REASONS[reason];
  // Any other seniority word the title filter matched, e.g. title:engineering_manager.
  if (reason.startsWith('title:')) return `${capitalize(reason.slice(6).replace(/_/g, ' '))} title`;
  return reason;
}

/**
 * Short "New York, NY" from a possibly longer location summary: the first
 * of several locations, without a trailing "(onsite …)" remark (the work
 * mode is shown separately), plus "+N" when there were more.
 */
export function shortLocation(job: { location_summary: string | null; location_raw: string | null }): string {
  const loc = job.location_summary ?? job.location_raw;
  if (!loc) return '—';
  const parts = loc
    .split(/;|\||\n/)
    .map((p) => p.replace(/\s*\([^)]*\)?\s*$/, '').trim())
    .filter(Boolean);
  if (parts.length === 0) return '—';
  return parts.length > 1 ? `${parts[0]} +${parts.length - 1}` : parts[0];
}

/** "entry" -> "Entry". */
export function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** The id dir steps away from current in ids, or null at either end. */
export function stepId(ids: number[], current: number, dir: -1 | 1): number | null {
  const i = ids.indexOf(current);
  if (i < 0) return null;
  return ids[i + dir] ?? null;
}

/**
 * One quiet line of what a job is: where, how, what level, how many years.
 * Values the AI could not tell ("unknown") are left out.
 */
export function jobMeta(
  job: Pick<Job, 'location_summary' | 'location_raw' | 'work_mode' | 'seniority' | 'years_required'> &
    Partial<Pick<Job, 'pay_min' | 'pay_max' | 'pay_currency' | 'pay_period'>>,
): string {
  const known = (v: string | null | undefined) => (v && v !== 'unknown' ? capitalize(v) : null);
  const where = shortLocation(job);
  const mode = known(job.work_mode);
  return [
    where,
    // "Remote · Remote" when the location already says it.
    mode && mode.toLowerCase() !== where?.toLowerCase() ? mode : null,
    known(job.seniority),
    job.years_required != null ? `${job.years_required}+ yrs` : null,
    payText(job, true) || null,
  ]
    .filter((m) => m && m !== '—')
    .join(' · ');
}

const YOU_VERBS: Record<string, string> = {
  is: 'are', was: 'were', has: 'have', "isn't": "aren't", "hasn't": "haven't", "doesn't": "don't", does: 'do',
  lacks: 'lack', wants: 'want', targets: 'target', prefers: 'prefer', needs: 'need', seeks: 'seek', holds: 'hold',
  shows: 'show', matches: 'match', fits: 'fit', appears: 'appear', brings: 'bring', meets: 'meet',
};
const WHO = String.raw`(?:(?:the|this) )?(?:candidate|applicant)`;
const keepCase = (from: string, to: string) => (from[0] === from[0].toUpperCase() ? to[0].toUpperCase() + to.slice(1) : to);

/**
 * Fit reasons written before November 2026 speak of the user in the third
 * person ("matches the candidate's Python", "fits his interests"). This
 * puts the safe cases in the second person, as newer reasons are written:
 * possessives, and "the candidate" before a verb it knows. Anything else
 * is left as written rather than risk bad grammar.
 */
export function toYou(text: string): string {
  return text
    .replace(new RegExp(String.raw`\b${WHO}'s\b`, 'gi'), (m) => keepCase(m, 'your'))
    .replace(new RegExp(String.raw`\b${WHO} (${Object.keys(YOU_VERBS).join('|')})\b`, 'gi'), (m, verb: string) =>
      keepCase(m, `you ${YOU_VERBS[verb.toLowerCase()]}`))
    .replace(new RegExp(String.raw`\b(for|to|fits|suits|with|than) ${WHO}\b`, 'gi'), (_m, prep: string) => `${prep} you`)
    .replace(/\bhis\b/g, 'your')
    .replace(/\bHis\b/g, 'Your');
}

const PAY_SIGN: Record<string, string> = { USD: '$', CAD: 'CA$', AUD: 'A$', NZD: 'NZ$', SGD: 'S$', HKD: 'HK$' };

/** 120000 as "$120K", 112500 as "$112.5K", 45.5 as "$45.50" (the extension's form). */
function payAmount(n: number, sign: string): string {
  if (n >= 1000) return `${sign}${Number.isInteger(n / 1000) ? n / 1000 : (n / 1000).toFixed(1)}K`;
  return `${sign}${Number.isInteger(n) ? n : n.toFixed(2)}`;
}

/** The pay a posting states, as "$120K – $150K a year" or "$25 an hour"; '' when it states none. */
export function payText(job: Pick<Job, 'pay_min' | 'pay_max' | 'pay_currency' | 'pay_period'>, short = false): string {
  if (job.pay_min == null) return '';
  const sign = PAY_SIGN[job.pay_currency ?? 'USD'] ?? `${job.pay_currency} `;
  const lo = payAmount(job.pay_min, sign);
  const hi = job.pay_max != null && job.pay_max !== job.pay_min ? payAmount(job.pay_max, sign) : '';
  const per = job.pay_period === 'hour' ? (short ? '/hr' : ' an hour') : short ? '' : ' a year';
  return `${hi ? `${lo} – ${hi}` : lo}${per}`;
}

/** Share of the posting's keywords the user has (0..1), or null when the score has no keyword data. */
export function keywordShare(job: { skills_matched?: string[] | null; skills_missing?: string[] | null }): number | null {
  const have = job.skills_matched?.length ?? 0;
  const total = have + (job.skills_missing?.length ?? 0);
  return total ? have / total : null;
}

/**
 * The score's order with ties broken by keyword coverage (#375): the scorer
 * rates in coarse steps, so many jobs share a score, and the one whose
 * keywords you have more of goes first. Stable otherwise.
 */
export function breakScoreTies<T extends { fit_score: number | null; skills_matched?: string[] | null; skills_missing?: string[] | null }>(jobs: T[]): T[] {
  return jobs
    .map((j, i) => ({ j, i }))
    .sort((a, b) => {
      if (a.j.fit_score == null || a.j.fit_score !== b.j.fit_score) return a.i - b.i;
      return (keywordShare(b.j) ?? -1) - (keywordShare(a.j) ?? -1) || a.i - b.i;
    })
    .map(({ j }) => j);
}

/** The user's own calendar day of a time, as a date input wants it (YYYY-MM-DD). */
export function dayValue(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** An amount as people write it: 165000, $165,000, 165k, 1.2m, 10%. Null when empty, undefined when it can't be read. */
export function amount(s: string): number | null | undefined {
  const t = s.trim().toLowerCase().replace(/[$€£%\s]/g, '');
  if (!t) return null;
  const m = /^(\d{1,3}(?:[.,]\d{3})+|\d+(?:[.,]\d+)?)(k|m)?$/.exec(t);
  if (!m) return undefined;
  const n = Number(/^\d{1,3}(?:[.,]\d{3})+$/.test(m[1]) ? m[1].replace(/[.,]/g, '') : m[1].replace(',', '.'));
  return n * (m[2] === 'k' ? 1_000 : m[2] === 'm' ? 1_000_000 : 1);
}
