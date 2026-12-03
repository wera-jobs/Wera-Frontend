import { describe, expect, it } from 'vitest';
import type { Profile } from '../api/types';
import { requirements } from './requirements';

const facts = {
  years_required: null, seniority: null, work_mode: null, location_summary: null, location_raw: null,
  sponsorship: null, fit_parts: null, exclude_evidence: null,
} as const;
const me = (over: Partial<Profile['answers']> = {}, prefs: Partial<Profile['preferences']> = {}) => ({
  preferences: { role_families: [], levels: ['entry', 'mid'], max_years_required: 3, us_only: true, needs_sponsorship: false, ...prefs },
  answers: { years_experience: 3, work_modes: ['remote', 'hybrid'] as ('remote' | 'hybrid' | 'onsite')[], ...over },
});

describe('requirements (#374)', () => {
  it('leaves out what the posting does not state', () => {
    expect(requirements(facts, me())).toEqual([]);
  });

  it('checks years, level and work setup against the profile', () => {
    const rows = requirements({ ...facts, years_required: 5, seniority: 'junior', work_mode: 'onsite', location_summary: 'Hawthorne, CA' }, me());
    expect(rows).toEqual([
      { label: 'Experience', posting: '5 yrs+', you: '3 yrs', tone: 'warn' },
      { label: 'Level', posting: 'Junior', you: 'Entry level, Mid level', tone: 'ok' },
      { label: 'Where', posting: 'Onsite, Hawthorne, CA', you: 'Remote, Hybrid', tone: 'warn' },
    ]);
  });

  it('says what the profile lacks instead of guessing', () => {
    const rows = requirements({ ...facts, years_required: 2, work_mode: 'remote' }, { preferences: me().preferences, answers: {} });
    expect(rows.map((r) => [r.label, r.you, r.tone])).toEqual([
      ['Experience', undefined, 'info'],
      ['Where', undefined, 'info'],
    ]);
  });

  it('flags sponsorship only for someone who needs it', () => {
    const needs = me({ work_authorization: 'sponsorship_now' });
    expect(requirements({ ...facts, sponsorship: 'unknown' }, needs)).toEqual([
      { label: 'Sponsorship', posting: 'Not stated', you: 'You need it', tone: 'warn' },
    ]);
    expect(requirements({ ...facts, sponsorship: 'no' }, needs)[0].tone).toBe('bad');
    expect(requirements({ ...facts, sponsorship: 'yes' }, needs)[0].tone).toBe('ok');
    expect(requirements({ ...facts, sponsorship: 'unknown' }, me({ work_authorization: 'citizen_or_resident' }))).toEqual([]);
  });

  it('quotes the line that may rule the user out', () => {
    const rows = requirements({ ...facts, fit_parts: { role: 5, skills: 5, seniority: 5, domain: 5, location: 5, blocker: true }, exclude_evidence: 'Active TS/SCI clearance required' }, me());
    expect(rows).toEqual([{ label: 'Rules you out?', posting: 'Something in the posting may rule you out', tone: 'bad', quote: 'Active TS/SCI clearance required' }]);
  });
});
