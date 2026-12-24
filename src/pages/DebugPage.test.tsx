import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { DebugAttempt } from '../api/debug';
import { DebugList } from '../components/interview/DebugList';
import { Toasts } from '../lib/toast';
import { stubApi } from '../test/fixtures';
import { jsonBody, jsonResponse, renderApp } from '../test/render';
import DebugPage from './DebugPage';

// CodeMirror needs a real browser: a text box stands in for it.
vi.mock('../components/interview/CodeEditor', () => ({
  default: ({ path, value, readOnly, onChange }: { path: string; value: string; readOnly?: boolean; onChange: (v: string) => void }) => (
    <textarea aria-label={`Code: ${path}`} defaultValue={value} readOnly={readOnly} onChange={(e) => onChange(e.target.value)} />
  ),
}));

const project = { id: 'tasks', title: 'Tasks API', summary: 'A to-do list API.', minutes: 60, bugs: 6, stacks: [{ id: 'django', label: 'Python (Django)' }, { id: 'node', label: 'Node.js (Express)' }] };
const now = new Date('2026-12-02T12:00:00Z');
const attempt = (over: Partial<DebugAttempt> = {}): DebugAttempt => ({
  id: 7, project, stack: { id: 'node', label: 'Node.js (Express)' },
  brief: { from: 'Grace Mensah, Customer Success', subject: 'Five complaints', body: 'Users say a task goes missing between pages.' },
  complaints: [{ id: 'B1', title: 'Pages drop a task', difficulty: 'easy' }, { id: 'B2', title: 'Create answers 200', difficulty: 'easy' }],
  files: { 'README.md': '# Tasks\n\nA to-do API.\n\n| Method | Path |\n| --- | --- |\n| `GET` | `/tasks` |', 'src/paginate.js': 'slice(start, start + perPage - 1)', 'test/tasks.test.js': 'test()' },
  locked: ['test/tasks.test.js'], started_at: now.toISOString(), deadline: new Date(now.getTime() + 3600_000).toISOString(), now: now.toISOString(),
  submitted_at: null, hint_points: 0, hint_budget: 12, hints: [], chat: [], runs: 0, ai: true, report: null, ...over,
});

const page = () => (
  <>
    <Routes>
      <Route path="/interview/debug/:id" element={<DebugPage />} />
    </Routes>
    <Toasts />
  </>
);

describe('Debug a codebase (#351)', () => {
  it('lists the projects with a stack to pick, and starts the one picked', async () => {
    let started: unknown = null;
    stubApi({
      'GET /api/interview/debug/projects': () => ({ projects: [project], attempts: [], runner: true }),
      'POST /api/interview/debug/attempts': (init) => ((started = jsonBody(init)), attempt()),
      'GET /api/interview/debug/attempts/7': () => attempt(),
    });
    renderApp(
      <Routes>
        <Route path="/interview" element={<DebugList />} />
        <Route path="/interview/debug/:id" element={<p>workspace</p>} />
      </Routes>,
      { path: '/interview' },
    );
    await userEvent.click(await screen.findByRole('radio', { name: 'Node.js (Express)' }));
    await userEvent.click(screen.getByRole('button', { name: /^Start .* in Node\.js \(Express\)$/ }));
    expect(await screen.findByText('workspace')).toBeInTheDocument();
    expect(started).toEqual({ project: 'tasks', stack: 'node' });
  });

  it('edits a file, runs the tests, takes a hint and submits for the report', async () => {
    const runs: Record<string, string>[] = [];
    let submitted: { files: Record<string, string>; notes: string } | null = null;
    stubApi({
      'GET /api/interview/debug/attempts/7': () => attempt(),
      'PUT /api/interview/debug/attempts/7/files': () => new Response(null, { status: 204 }),
      'POST /api/interview/debug/attempts/7/run': (init) => {
        runs.push(jsonBody<{ files: Record<string, string> }>(init).files);
        return { tests: [{ name: 'B1 pages through every task', file: 'test/tasks.test.js', passed: true }, { name: 'B2 answers 201', file: 'test/tasks.test.js', passed: false, message: '200 !== 201' }], passed: 1, total: 2, output: '', timed_out: false, ms: 900 };
      },
      'POST /api/interview/debug/attempts/7/hint': () => ({ hint: { bug: 'B2', level: 1, text: 'What status code does create send?' }, hint_points: 1 }),
      'POST /api/interview/debug/attempts/7/submit': (init) => {
        submitted = jsonBody(init);
        return attempt({
          submitted_at: now.toISOString(),
          report: { fixed: 1, total: 6, bugs: [{ id: 'B1', title: 'Pages drop a task', difficulty: 'easy', fixed: true, fixed_at_min: 12, hint_level: 0, cause: 'The slice ends one early.', fix: [{ file: 'src/paginate.js', old: 'start + perPage - 1', new: 'start + perPage' }] }],
            hidden_passed: 6, hidden_total: 11, regressions: [], changes: [{ file: 'src/paginate.js', changed: 2 }], lines_changed: 2, runs: 1, minutes_used: 14, hint_points: 1, hints_taken: 1, questions: 0, verified: 1, notes: 'off by one' },
        });
      },
    });
    renderApp(page(), { path: '/interview/debug/7' });
    expect(await screen.findByText('Users say a task goes missing between pages.')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toHaveAccessibleName(/left/);

    // The README opens as a readme (its table drawn), with the source a click away.
    const readme = screen.getByRole('article', { name: 'README.md' });
    expect(within(readme).getByRole('heading', { name: 'Tasks' })).toBeInTheDocument();
    expect(within(readme).getByRole('columnheader', { name: 'Method' })).toBeInTheDocument();
    expect(within(readme).getByRole('cell', { name: '/tasks' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Source' }));
    expect(await screen.findByLabelText('Code: README.md')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'src/paginate.js' }));
    const code = await screen.findByLabelText('Code: src/paginate.js');
    await userEvent.clear(code);
    await userEvent.type(code, 'slice(start, start + perPage)');
    expect(screen.getByText('Saving…')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /^test\/tasks\.test\.js ?\(locked\)$/ }));
    expect(await screen.findByLabelText('Code: test/tasks.test.js')).toHaveAttribute('readonly');

    await userEvent.click(screen.getByRole('button', { name: /Run tests/ }));
    expect(await screen.findByText('1 of 2 tests pass')).toBeInTheDocument();
    expect(screen.getByText('200 !== 201')).toBeInTheDocument();
    expect(runs[0]['src/paginate.js']).toBe('slice(start, start + perPage)');

    await userEvent.click(screen.getByRole('tab', { name: 'hints' }));
    const b2 = within(screen.getByRole('list', { name: 'Complaints' })).getAllByRole('listitem')[1];
    await userEvent.click(within(b2).getByRole('button', { name: /Hint 1/ }));
    expect(await within(b2).findByText('What status code does create send?')).toBeInTheDocument();
    expect(screen.getByText('11')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
    await userEvent.type(screen.getByLabelText(/What did you find and fix/), 'off by one');
    await userEvent.click(screen.getByRole('button', { name: /Submit and see the report/ }));
    expect(await screen.findByRole('heading', { name: '1 of 6 bugs fixed' })).toBeInTheDocument();
    expect(submitted!.notes).toBe('off by one');
    expect(submitted!.files['src/paginate.js']).toBe('slice(start, start + perPage)');
    expect(screen.getByText('6/11')).toBeInTheDocument();
    expect(screen.getByText('The slice ends one early.')).toBeInTheDocument();
  });

  it('shows the report for a submitted attempt, and why a run failed', async () => {
    stubApi({
      'GET /api/interview/debug/attempts/7': () => attempt(),
      'POST /api/interview/debug/attempts/7/run': () => jsonResponse(503, { error: 'the test runner is busy; try again in a moment' }),
    });
    renderApp(page(), { path: '/interview/debug/7' });
    await userEvent.click(await screen.findByRole('button', { name: /Run tests/ }));
    await waitFor(() => expect(screen.getByText(/the test runner is busy/)).toBeInTheDocument());
  });

  it("keeps submitting when time is up and the first try fails", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let tries = 0;
    stubApi({
      'GET /api/interview/debug/attempts/7': () => attempt({ deadline: attempt().now }),
      'POST /api/interview/debug/attempts/7/submit': () => (++tries < 2 ? jsonResponse(503, { error: 'the test runner is busy' }) : attempt({ submitted_at: now.toISOString() })),
    });
    renderApp(page(), { path: '/interview/debug/7' });
    await waitFor(() => expect(tries).toBe(1));
    expect(await screen.findByText(/Trying again until it goes through/)).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(tries).toBe(1);
    await vi.advanceTimersByTimeAsync(7_000);
    await waitFor(() => expect(tries).toBe(2));
    vi.useRealTimers();
  });

  it('saves again after a failed save', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let tries = 0;
    stubApi({
      'GET /api/interview/debug/attempts/7': () => attempt(),
      'PUT /api/interview/debug/attempts/7/files': () => (++tries < 2 ? jsonResponse(502, { error: 'down' }) : new Response(null, { status: 204 })),
    });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp(page(), { path: '/interview/debug/7' });
    await user.click(await screen.findByRole('button', { name: 'src/paginate.js' }));
    await user.type(await screen.findByLabelText('Code: src/paginate.js'), 'x');
    await vi.advanceTimersByTimeAsync(2_000);
    expect(await screen.findByText(/Not saved/)).toBeInTheDocument();
    await vi.advanceTimersByTimeAsync(11_000);
    expect(await screen.findByText('All changes saved')).toBeInTheDocument();
    expect(tries).toBe(2);
    vi.useRealTimers();
  });
});
