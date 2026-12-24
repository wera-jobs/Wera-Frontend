import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { JobDetail } from '../api/types';
import { Toasts } from '../lib/toast';
import { fixtures, stubApi } from '../test/fixtures';
import { jsonBody, renderApp } from '../test/render';
import { amount } from '../lib/format';
import { JobOfferPanel } from './JobOfferPanel';

describe('Offer form (#449)', () => {
  it('reads amounts as people write them, and says when it cannot', () => {
    for (const [s, n] of [['165k', 165_000], ['$165,000', 165_000], ['165.000', 165_000], ['1.2m', 1_200_000], ['12.5%', 12.5], ['12,5', 12.5], ['165000', 165_000], ['', null], ['tbd', undefined], ['100-120k', undefined]] as const)
      expect(amount(s), s).toBe(n);
  });

  it('sends 165k as 165000, refuses text, and clears the form after deleting', async () => {
    const job = { ...(fixtures.job as unknown as JobDetail), application_status: 'offer' as const };
    const sent: unknown[] = [];
    let offer: object | null = null;
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    stubApi({
      [`GET /api/jobs/${job.id}/offer`]: () => ({ offer }),
      [`PUT /api/jobs/${job.id}/offer`]: (init) => {
        const v = jsonBody(init);
        sent.push(v);
        offer = { ...v, updated_at: '2026-12-24T00:00:00Z' };
        return offer;
      },
      [`DELETE /api/jobs/${job.id}/offer`]: () => ((offer = null), new Response(null, { status: 204 })),
    });
    renderApp(<><JobOfferPanel job={job} /><Toasts /></>);
    const base = await screen.findByLabelText('Base ($)');
    await userEvent.type(base, 'about 165');
    await userEvent.click(screen.getByRole('button', { name: 'Save offer' }));
    expect(await screen.findByText(/Base should be a number/)).toBeInTheDocument();
    expect(sent).toHaveLength(0);
    await userEvent.clear(base);
    await userEvent.type(base, '165k');
    await userEvent.click(screen.getByRole('button', { name: 'Save offer' }));
    await waitFor(() => expect(sent[0]).toMatchObject({ base_salary: 165_000 }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete offer' }));
    await waitFor(() => expect(screen.getByLabelText('Base ($)')).toHaveValue(''));
  });
});
