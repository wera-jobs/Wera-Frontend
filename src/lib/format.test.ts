import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  breakScoreTies,
  capitalize, compact, jobMeta, minutesUntil, money, payText, pct, prettyReason, relTime, runDuration, shortLocation, stepId, toYou, verdictOf,
} from './format';

describe('verdictOf', () => {
  it.each([
    [null, 'poor'], [95, 'strong'], [80, 'strong'], [79, 'good'], [65, 'good'], [50, 'stretch'], [10, 'poor'],
  ] as const)('%s -> %s', (score, verdict) => expect(verdictOf(score)).toBe(verdict));
});

describe('time', () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date('2026-10-10T12:00:00Z') }));
  afterEach(() => vi.useRealTimers());

  it('relTime', () => {
    expect(relTime(null)).toBe('—');
    expect(relTime('2026-10-10T12:05:00Z')).toBe('just now');
    expect(relTime('2026-10-10T11:45:00Z')).toBe('15m ago');
    expect(relTime('2026-10-10T09:00:00Z')).toBe('3h ago');
    expect(relTime('2026-10-07T12:00:00Z')).toBe('3d ago');
    expect(relTime('2026-06-10T12:00:00Z')).toBe('4mo ago');
  });

  it('minutesUntil', () => {
    expect(minutesUntil('2026-10-10T12:30:30Z')).toBe(30);
    expect(minutesUntil('2026-10-10T11:00:00Z')).toBeLessThan(0);
    expect(minutesUntil(null)).toBe(0);
  });
});

describe('numbers', () => {
  it('money', () => {
    expect(money(null)).toBe('—');
    expect(money(0)).toBe('$0');
    expect(money(0.000341)).toBe('$0.000341');
    expect(money(2.5)).toBe('$2.50');
    expect(money(1234.567)).toBe('$1,234.57');
  });
  it('compact', () => {
    expect(compact(712_300)).toBe('712.3k');
    expect(compact(1_200_000)).toBe('1.2M');
    expect(compact(999_960)).toBe('1M');
    expect(compact(2000)).toBe('2k');
    expect(compact(42)).toBe('42');
    expect(compact(Number.NaN)).toBe('—');
  });
  it('pct and runDuration', () => {
    expect(pct(88.66)).toBe('88.7%');
    expect(pct(undefined)).toBe('—');
    expect(runDuration('2026-10-10T12:00:00Z', null)).toBe('…');
    expect(runDuration('2026-10-10T12:00:00Z', '2026-10-10T12:00:02.4Z')).toBe('2.4s');
    expect(runDuration('2026-10-10T12:00:00Z', '2026-10-10T12:01:12Z')).toBe('1m 12s');
    expect(runDuration('2026-10-10T12:00:00Z', '2026-10-10T12:01:59.7Z')).toBe('2m 0s');
    expect(runDuration('2026-10-10T12:00:00Z', '2026-10-10T12:00:59.97Z')).toBe('1m 0s');
  });
});

describe('labels', () => {
  it('prettyReason', () => {
    expect(prettyReason('llm:years>3')).toBe('Needs more than 3 years');
    expect(prettyReason('location:non_us')).toBe('Non-US location');
    expect(prettyReason('title:engineering_manager')).toBe('Engineering manager title');
    expect(prettyReason('something:else')).toBe('something:else');
  });
  it('shortLocation', () => {
    expect(shortLocation({ location_summary: 'New York, NY; Austin, TX', location_raw: null })).toBe('New York, NY +1');
    expect(shortLocation({ location_summary: 'Remote (US only)', location_raw: null })).toBe('Remote');
    expect(shortLocation({ location_summary: null, location_raw: null })).toBe('—');
  });
  it('capitalize and stepId', () => {
    expect(capitalize('entry')).toBe('Entry');
    expect(stepId([4, 7, 9], 7, 1)).toBe(9);
    expect(stepId([4, 7, 9], 4, -1)).toBeNull();
    expect(stepId([4, 7, 9], 5, 1)).toBeNull();
  });
});

describe('toYou', () => {
  it.each([
    ["This mid-level MLE role matches the candidate's 3 years of experience.", 'This mid-level MLE role matches your 3 years of experience.'],
    ['Defense autonomy fits his interests, but it needs clearance.', 'Defense autonomy fits your interests, but it needs clearance.'],
    ['Candidate is a senior QA/SDET in software, and Costa Mesa onsite is unwanted.', 'You are a senior QA/SDET in software, and Costa Mesa onsite is unwanted.'],
    ['Entry-level role; the candidate targets senior QA roles in Seattle.', 'Entry-level role; you target senior QA roles in Seattle.'],
    ['Not the research leadership work this candidate targets.', 'Not the research leadership work you target.'],
    ['A step down for this candidate.', 'A step down for you.'],
    ["Strong match: Python and SQL align with the candidate's skills, and the applicant has led teams.", 'Strong match: Python and SQL align with your skills, and you have led teams.'],
  ])('rewrites %s', (from, to) => {
    expect(toYou(from)).toBe(to);
  });

  it('leaves what it cannot rewrite safely', () => {
    expect(toYou('Needs Top Secret clearance he likely lacks.')).toBe('Needs Top Secret clearance he likely lacks.');
    expect(toYou('Strong fit for your Python work.')).toBe('Strong fit for your Python work.');
  });
});

describe('jobMeta', () => {
  it('drops what the AI could not tell', () => {
    expect(jobMeta({ location_summary: 'San Francisco, CA', location_raw: null, work_mode: 'unknown', seniority: 'entry', years_required: 1 }))
      .toBe('San Francisco, CA · Entry · 1+ yrs');
  });

  it('says remote once when the location already does', () => {
    expect(jobMeta({ location_summary: 'Remote (US)', location_raw: null, work_mode: 'remote', seniority: 'mid', years_required: null }))
      .toBe('Remote · Mid');
    expect(jobMeta({ location_summary: 'Austin, TX', location_raw: null, work_mode: 'remote', seniority: null, years_required: null }))
      .toBe('Austin, TX · Remote');
  });
});

describe('pay', () => {
  const job = (pay_min: number | null, pay_max: number | null, pay_period: 'hour' | 'year' | null = 'year', pay_currency = 'USD') => ({ pay_min, pay_max, pay_period, pay_currency });
  it('reads as the posting states it, in the extension\'s form', () => {
    expect(payText(job(120000, 150000))).toBe('$120K – $150K a year');
    expect(payText(job(95000, 112500))).toBe('$95K – $112.5K a year');
    expect(payText(job(25.5, 31, 'hour'))).toBe('$25.50 – $31 an hour');
    expect(payText(job(80000, 80000))).toBe('$80K a year');
    expect(payText(job(125100, 175100, 'year', 'CAD'))).toBe('CA$125.1K – CA$175.1K a year');
    expect(payText(job(null, null, null))).toBe('');
  });
  it('is short on cards, and joins a job\'s other facts', () => {
    expect(payText(job(25, 31, 'hour'), true)).toBe('$25 – $31/hr');
    expect(jobMeta({ location_summary: 'Austin, TX', location_raw: 'Austin, TX', work_mode: 'remote', seniority: 'mid', years_required: 3, ...job(120000, 150000) }))
      .toBe('Austin, TX · Remote · Mid · 3+ yrs · $120K – $150K');
  });
});

describe('breakScoreTies (#375)', () => {
  const j = (id: number, fit_score: number | null, have: number, miss: number) => ({
    id, fit_score, skills_matched: Array.from({ length: have }, (_, i) => `s${i}`), skills_missing: Array.from({ length: miss }, (_, i) => `m${i}`),
  });
  it('puts the job with more of its keywords first among equal scores, and keeps the rest in order', () => {
    const order = breakScoreTies([j(1, 88, 2, 8), j(2, 88, 9, 1), j(3, 80, 1, 9), j(4, 62, 0, 0), j(5, 62, 3, 3), j(6, null, 9, 0)]);
    expect(order.map((x) => x.id)).toEqual([2, 1, 3, 5, 4, 6]);
  });
});
