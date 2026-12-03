import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { fixtures, stubApi } from '../test/fixtures';
import { jsonBody, renderApp } from '../test/render';
import type { JobDetail } from '../api/types';
import { JobDrawer } from './JobDrawer';
import { MatchLine } from './FitEvidence';

const job = {
  ...fixtures.job, id: 801, title: 'SRE', company: 'Acme', description: 'About it.', fit_score: 84, reason: 'Fits.',
  skills_matched: ['Linux', 'Kubernetes'], skills_missing: ['Terraform'], years_required: 2, seniority: 'entry',
  sponsorship: 'unknown', estimated_score: null, deep: null, fit_parts: { role: 8, skills: 8, seniority: 8, domain: 5, location: 9, blocker: false },
} as JobDetail;

describe('the score in the job view (#374)', () => {
  it('shows keywords and the posting checked against the profile, not rating bars', async () => {
    const posted: unknown[] = [];
    stubApi({
      [`GET /api/jobs/${job.id}`]: () => job,
      'POST /api/profile/skills': (init) => (posted.push(jsonBody(init)), { skill: 'Terraform', added: true }),
    });
    renderApp(<JobDrawer jobId={job.id} onClose={() => {}} onNavigate={() => {}} />);
    expect(await screen.findByText('2 of 3 keywords on your profile')).toBeInTheDocument();
    expect(within(screen.getByLabelText('Keywords you have')).getByText('Kubernetes')).toBeInTheDocument();
    const checks = await screen.findByRole('list', { name: 'What the posting asks for' });
    expect(within(checks).getByText('Sponsorship')).toBeInTheDocument();
    expect(within(checks).getByText('Not stated')).toBeInTheDocument();
    expect(within(checks).getByText('Entry')).toBeInTheDocument();
    expect(screen.queryByText('Partly')).toBeNull();
    expect(screen.queryByLabelText('How the score breaks down')).toBeNull();

    await userEvent.click(within(screen.getByLabelText("Keywords you're missing")).getByRole('button', { name: /Terraform/ }));
    await waitFor(() => expect(posted).toEqual([{ skill: 'Terraform', job_id: job.id }]));
  });
});

describe('the card line (#375)', () => {
  it('shows the keyword count, the first keywords and the one thing to check, not the AI paragraph', async () => {
    stubApi();
    renderApp(<MatchLine job={{ ...job, skills_matched: ['Linux', 'Kubernetes', 'Go', 'Python'] }} fallback="A long AI paragraph." />);
    expect(await screen.findByText('Sponsorship: Not stated')).toBeInTheDocument();
    expect(screen.getByText('4/5 keywords')).toBeInTheDocument();
    expect(screen.getByText('+1')).toBeInTheDocument();
    expect(screen.queryByText('A long AI paragraph.')).toBeNull();
  });

  it('falls back to the reason when the score has no keywords or requirements', () => {
    stubApi();
    renderApp(<MatchLine job={{ ...job, skills_matched: [], skills_missing: [], years_required: null, seniority: null, sponsorship: null, work_mode: null, location_summary: null, location_raw: null }} fallback="Fits." />);
    expect(screen.getByText('Fits.')).toBeInTheDocument();
  });
});
