// Each requirement a posting states, set against the user's profile (#374).
import type { Job, Profile } from '../api/types';
import { capitalize } from './format';

export type CheckTone = 'ok' | 'warn' | 'bad' | 'info';

export interface Requirement {
  label: string;
  /** What the posting says. */
  posting: string;
  /** What the user's profile says, when it says anything. */
  you?: string;
  tone: CheckTone;
  /** The posting's own words, when Wera kept them. */
  quote?: string;
}

// The scorer's levels ("junior") against the profile's ("entry").
const LEVEL_FITS: Record<string, string[]> = {
  entry: ['internship', 'entry'],
  junior: ['entry', 'mid'],
  mid: ['mid'],
  senior: ['senior', 'management'],
};
const LEVEL_NAMES: Record<string, string> = {
  internship: 'Internship',
  entry: 'Entry level',
  mid: 'Mid level',
  senior: 'Senior',
  management: 'Management',
};
const MODE_NAMES = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'Onsite' } as const;

const years = (n: number) => `${n} yr${n === 1 ? '' : 's'}`;
const list = (xs: string[]) => xs.join(', ');

type JobFacts = Pick<
  Job,
  'years_required' | 'seniority' | 'work_mode' | 'location_summary' | 'location_raw' | 'sponsorship' | 'fit_parts' | 'exclude_evidence'
>;

/** Each requirement the posting states, checked against the profile. Unstated ones are left out. */
export function requirements(job: JobFacts, profile?: Pick<Profile, 'preferences' | 'answers'> | null): Requirement[] {
  const rows: Requirement[] = [];
  const answers = profile?.answers ?? {};
  const prefs = profile?.preferences;

  if (job.years_required != null) {
    const have = answers.years_experience;
    rows.push({
      label: 'Experience',
      posting: `${years(job.years_required)}+`,
      you: have != null ? years(have) : undefined,
      tone: have == null ? 'info' : have >= job.years_required ? 'ok' : 'warn',
    });
  }

  if (job.seniority && job.seniority !== 'unknown') {
    const accepted = prefs?.levels ?? [];
    const fits = (LEVEL_FITS[job.seniority] ?? [job.seniority]).some((l) => accepted.includes(l));
    rows.push({
      label: 'Level',
      posting: capitalize(job.seniority),
      you: accepted.length ? list(accepted.map((l) => LEVEL_NAMES[l] ?? capitalize(l))) : undefined,
      tone: accepted.length === 0 ? 'info' : fits ? 'ok' : 'warn',
    });
  }

  const place = job.location_summary || job.location_raw || '';
  if ((job.work_mode && job.work_mode !== 'unknown') || place) {
    const mode = job.work_mode && job.work_mode !== 'unknown' ? job.work_mode : null;
    const modes = answers.work_modes ?? [];
    const yours = [modes.length ? list(modes.map((m) => MODE_NAMES[m])) : '', answers.locations ?? ''].filter(Boolean).join(' · ');
    rows.push({
      label: 'Where',
      posting: [mode ? MODE_NAMES[mode] : '', place].filter(Boolean).join(', '),
      you: yours || undefined,
      tone: !mode || modes.length === 0 ? 'info' : modes.includes(mode) ? 'ok' : 'warn',
    });
  }

  const auth = answers.work_authorization;
  const needs = prefs?.needs_sponsorship || auth === 'sponsorship_now' || auth === 'sponsorship_future';
  if (needs) {
    const s = job.sponsorship ?? 'unknown';
    rows.push({
      label: 'Sponsorship',
      posting: s === 'yes' ? 'Sponsors visas' : s === 'no' ? 'No sponsorship' : 'Not stated',
      you: 'You need it',
      tone: s === 'yes' ? 'ok' : s === 'no' ? 'bad' : 'warn',
    });
  } else if (job.sponsorship === 'no' && (auth === 'citizen_or_resident' || prefs?.needs_sponsorship === false)) {
    rows.push({ label: 'Sponsorship', posting: 'No sponsorship', you: 'Not needed', tone: 'ok' });
  }

  if (job.fit_parts?.blocker) {
    rows.push({
      label: 'Rules you out?',
      posting: 'Something in the posting may rule you out',
      tone: 'bad',
      quote: job.exclude_evidence ?? undefined,
    });
  }
  return rows;
}

