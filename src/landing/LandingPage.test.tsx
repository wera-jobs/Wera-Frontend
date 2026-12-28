import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { RequireAuth } from '../auth/RequireAuth';
import { stubApi } from '../test/fixtures';
import { renderApp } from '../test/render';
import InfoPage from './InfoPage';
import { classifyRole } from './recentJobs';

const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
/** A posting as GET /api/public/recent-jobs sends it; the companies are invented. */
const feedJob = (id: number, title: string, company: string) => ({
  id, title, company_id: id, company, industry: 'software', logo_url: undefined, location: 'Austin, TX', work_mode: 'hybrid',
  pay_min: 120000, pay_max: 150000, pay_currency: 'USD', pay_period: 'year', sponsorship: 'unknown', h1b_filer: false,
  source: 'greenhouse', first_seen_at: hoursAgo(2 + id / 100),
});
const FEED = [
  feedJob(1, 'Analytics Engineer', 'Orchard AI'), feedJob(2, 'Clinical Research Coordinator', 'Ridgeline Health'),
  feedJob(3, 'Backend Engineer, Payments', 'Tidewater Pay'), feedJob(4, 'Supply Chain Analyst', 'Northwind Freight'),
  feedJob(5, 'Product Designer, Growth', 'Lumen Studio'), feedJob(6, 'Field Service Technician', 'Halden Robotics'),
];

describe('landing page', () => {
  it('greets signed-out visitors at the front door with live numbers', async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/stats': () => ({ companies: 572, industries: 28, open_jobs: 43742, h1b_filings: 495460, h1b_employers: 57990 }),
    });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByRole('heading', { level: 1, name: /Find the jobs that fit you/ })).toBeInTheDocument();
    expect(await screen.findByText('495.5k')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Get started/ })[0]).toHaveAttribute('href', '/signup');
    expect(screen.getAllByRole('link', { name: /Log in/ })[0]).toHaveAttribute('href', '/login');
  });

  it('opens at once for visitors, without waiting for the server', async () => {
    stubApi({ 'GET /api/auth/me': () => new Promise<Response>(() => {}) });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByRole('heading', { level: 1, name: /Find the jobs that fit you/ })).toBeInTheDocument();
    expect(screen.getByText('5,100')).toBeInTheDocument();
  });

  it('keeps someone who was signed in here on the loading screen', async () => {
    localStorage.setItem('wera-session', '1');
    stubApi({ 'GET /api/auth/me': () => new Promise<Response>(() => {}) });
    const { container } = renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    await waitFor(() => expect(container.querySelector('.boot')).toBeInTheDocument());
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
  });

  it('remembers a signed-in visit and forgets it after a 401', async () => {
    stubApi();
    const { unmount } = renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByText('today')).toBeInTheDocument();
    expect(localStorage.getItem('wera-session')).toBe('1');
    unmount();

    stubApi({ 'GET /api/auth/me': () => new Response('{}', { status: 401 }), 'GET /api/public/stats': () => ({}) });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    await waitFor(() => expect(localStorage.getItem('wera-session')).toBeNull());
  });

  it('shows one product screen at a time, in a list of what comes after the match', async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/stats': () => ({ companies: 572, industries: 28, open_jobs: 43742, h1b_filings: 495460, h1b_employers: 57990 }),
    });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByRole('heading', { level: 2, name: 'Everything after the match.' })).toBeInTheDocument();
    const resume = screen.getByRole('button', { name: 'Resume editor' });
    const tracker = screen.getByRole('button', { name: 'Application tracker' });
    expect(resume).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(tracker);
    expect(tracker).toHaveAttribute('aria-expanded', 'true');
    expect(resume).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getAllByRole('img', { name: /A board of job applications/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('img', { name: /The resume editor/ })).not.toBeInTheDocument();
  });

  it('ends with a company footer linking to the company and legal pages', async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/stats': () => ({ companies: 572, industries: 28, open_jobs: 43742, h1b_filings: 495460, h1b_employers: 57990 }),
    });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    const company = await screen.findByRole('navigation', { name: 'Company' });
    expect(within(company).getByRole('link', { name: 'Careers' })).toHaveAttribute('href', '/careers');
    expect(screen.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getByText('Texas, United States')).toBeInTheDocument();
    expect(screen.queryByText(/never applies for you/)).not.toBeInTheDocument();
  });

  it("fills the hero with today's real postings and says how fresh they are", async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/recent-jobs': () => ({ jobs: FEED }),
    });
    const { container } = renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByText('Updated 2h ago from company career pages')).toBeInTheDocument();
    const field = container.querySelector('.hero-field');
    expect(field).toHaveAttribute('aria-hidden', 'true');
    expect(field?.querySelector('[data-text="Analytics Engineer"]')).not.toBeNull();
    expect(field?.querySelector('[data-text="Orchard AI"]')).not.toBeNull();
  });

  it('leaves the age off once the newest posting is a few hours old', async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/recent-jobs': () => ({ jobs: FEED.map((j) => ({ ...j, first_seen_at: hoursAgo(5) })) }),
    });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByText('Straight from company career pages')).toBeInTheDocument();
    expect(screen.queryByText(/^Updated/)).not.toBeInTheDocument();
  });

  it('draws kinds of roles, never employer names, while the feed is away', async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/recent-jobs': () => new Response('{}', { status: 500 }),
    });
    const { container } = renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByText('Straight from company career pages')).toBeInTheDocument();
    const field = container.querySelector('.hero-field') as HTMLElement;
    expect(field.querySelector('[data-text="Registered Nurse, ICU"]')).not.toBeNull();
    expect(field.querySelector('.hero-field-company')).toBeNull();
  });

  it("looks employers up in the filings, and shows only what they hold (#460)", async () => {
    const summary = (key: string) => key === 'orchard' ? {
      key, name: 'Orchard AI', filings: 41, new_hires: 9, wage_median: 151000, period: { from: '2025-07-01', to: '2026-06-30' },
      levels: [{ label: 'II', filings: 30, median_wage: 140000 }, { label: 'I', filings: 11, median_wage: 118000 }],
      titles: [{ label: 'Field Botanist', filings: 20, median_wage: 140000 }],
    } : { key, name: `${key} filed`, filings: 7, new_hires: 1, wage_median: 99000, levels: [], titles: [], period: { from: '2025-07-01', to: '2026-06-30' } };
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/stats': () => ({ companies: 572, industries: 28, open_jobs: 43742, h1b_filings: 495460, h1b_employers: 57990 }),
      'GET /api/public/h1b/employer': (_init, url) => summary(url.searchParams.get('key') ?? ''),
      'GET /api/public/h1b/employers': (_init, url) => ({ employers: (url.searchParams.get('q') ?? '').startsWith('orch') ? [{ key: 'orchard', name: 'Orchard AI', filings: 41, median_wage: 151000 }] : [] }),
    });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByRole('heading', { level: 3, name: 'stripe filed' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'NVIDIA' }));
    expect(await screen.findByRole('heading', { level: 3, name: 'nvidia filed' })).toBeInTheDocument();
    expect(screen.queryByText(/by DOL level/)).not.toBeInTheDocument();

    const search = screen.getByLabelText('Look up an employer');
    await userEvent.type(search, 'orch');
    await userEvent.click(await screen.findByRole('button', { name: /Orchard AI/ }));
    expect(await screen.findByRole('heading', { level: 3, name: 'Orchard AI' })).toBeInTheDocument();
    expect(screen.getAllByText(/^Lvl /).map((e) => e.textContent)).toEqual(['Lvl I', 'Lvl II']);
    expect(screen.getByText('Field Botanist')).toBeInTheDocument();
    expect(screen.getByText('certified filings, year to Jun 2026')).toBeInTheDocument();

    await userEvent.clear(search);
    await userEvent.type(search, 'zzyzx');
    expect(await screen.findByText(/No H-1B filings found for/)).toBeInTheDocument();
    expect(screen.queryByText(/isn't in this/)).not.toBeInTheDocument();
  });

  it('says when the filings could not be loaded, without figures of its own', async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/h1b/employer': () => new Response('{}', { status: 500 }),
      'GET /api/public/recent-jobs': () => new Response('{}', { status: 500 }),
    });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );
    expect(await screen.findByText(/The filings could not be loaded/)).toBeInTheDocument();
    expect(screen.queryByText('median base')).not.toBeInTheDocument();
    expect(await screen.findByText(/The newest roles could not be loaded/)).toBeInTheDocument();
    expect(screen.getByText('0 live roles')).toBeInTheDocument();
  });

  it.each([
    ['Data Scientist, Growth', 'AI & Data'], ['Analytics Engineer', 'AI & Data'], ['Senior Product Designer', 'Product & Design'], ['Product Manager', 'Product & Design'],
    ['Account Executive', 'Finance & Ops'], ['Senior Accountant', 'Finance & Ops'], ['Backend Engineer, Payments', 'Engineering'], ['Registered Nurse, ICU', null], ['Forklift Operator', null],
  ])('puts %s under %s', (title, want) => expect(classifyRole(title)).toBe(want));

  it('filters jobs added today, toggles FAQ answers, and renders footer social placeholders', async () => {
    stubApi({
      'GET /api/auth/me': () => new Response('{}', { status: 401 }),
      'GET /api/public/recent-jobs': () => ({ jobs: FEED }),
    });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route index element={<p>today</p>} /></Route>
      </Routes>,
      { path: '/' },
    );

    expect(await screen.findByRole('heading', { level: 2, name: 'Jobs added today.' })).toBeInTheDocument();
    const designTab = screen.getByRole('tab', { name: 'Product & Design' });
    await userEvent.click(designTab);
    const list = screen.getByText('1 live role in Product & Design').parentElement!.parentElement!;
    expect(within(list).getByText('Product Designer, Growth')).toBeInTheDocument();
    expect(within(list).queryByText('Backend Engineer, Payments')).not.toBeInTheDocument();

    const autoApplyQ = screen.getByRole('button', { name: /Does Wera auto-apply/ });
    expect(autoApplyQ).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(autoApplyQ);
    expect(autoApplyQ).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByText(/Mass auto-applying hurts response rates/)).toBeInTheDocument();

    expect(screen.getByRole('img', { name: /LinkedIn/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /GitHub/ })).toBeInTheDocument();
  });

  it('shows a company page with the footer', () => {
    renderApp(<Routes><Route path="careers" element={<InfoPage page="careers" />} /></Routes>, { path: '/careers' });
    expect(screen.getByRole('heading', { level: 1, name: 'Careers' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Legal' })).toBeInTheDocument();
  });

  it('sends signed-out visitors elsewhere to log in', async () => {
    stubApi({ 'GET /api/auth/me': () => new Response('{}', { status: 401 }) });
    renderApp(
      <Routes>
        <Route element={<RequireAuth />}><Route path="jobs" element={<p>jobs</p>} /></Route>
        <Route path="login" element={<p>login page</p>} />
      </Routes>,
      { path: '/jobs' },
    );
    expect(await screen.findByText('login page')).toBeInTheDocument();
  });
});
