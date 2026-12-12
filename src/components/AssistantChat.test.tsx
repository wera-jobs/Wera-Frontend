import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { answerParts, groupThreads, plainAnswer } from '../api/assistant';
import { jsonBody, jsonResponse, mockApi, renderApp } from '../test/render';
import { Toasts } from '../lib/toast';
import { AssistantChat } from './AssistantChat';
import { ChatMarkdown } from './ChatMarkdown';

/** A streamed answer, sent in two network chunks that split an event. */
function stream(events: [string, unknown][]) {
  const text = events.map(([e, d]) => `event: ${e}\ndata: ${JSON.stringify(d)}\n\n`).join('');
  const half = Math.floor(text.length / 2);
  return new Response(
    new ReadableStream({
      start(c) {
        c.enqueue(new TextEncoder().encode(text.slice(0, half)));
        c.enqueue(new TextEncoder().encode(text.slice(half)));
        c.close();
      },
    }),
    { headers: { 'Content-Type': 'text/event-stream' } },
  );
}

describe('AssistantChat', () => {
  it('asks about a job, streams the answer and shows the data it used', async () => {
    const saved: { id: number; role: string; content: string; sources: string[]; created_at: string }[] = [];
    let asked: Record<string, unknown> | null = null;
    mockApi({
      'GET /api/assistant/threads': () => ({ threads: saved.length ? [{ id: 9, job_id: 5, title: 'SRE at Acme', created_at: '', updated_at: '' }] : [], daily_limit: 30, questions_left: 30, enabled: true }),
      'GET /api/assistant/threads/9': () => ({ thread: { id: 9, job_id: 5, title: 'SRE at Acme', created_at: '', updated_at: '' }, messages: saved }),
      'POST /api/assistant': (init) => {
        asked = jsonBody(init);
        saved.push(
          { id: 1, role: 'user', content: 'Should I apply?', sources: [], created_at: '' },
          { id: 2, role: 'assistant', content: 'Yes: it wants Kubernetes [job] and you run it [resume].', sources: ['resume', 'job'], created_at: '' },
        );
        return stream([
          ['thread', { thread_id: 9, title: 'SRE at Acme', job_id: 5 }],
          ['delta', { text: 'Yes: it wants Kubernetes [job] ' }],
          ['delta', { text: 'and you run it [resume].' }],
          ['done', { message_id: 2, content: 'Yes: it wants Kubernetes [job] and you run it [resume].', sources: ['resume', 'job'] }],
        ]);
      },
    });
    renderApp(<AssistantChat jobId={5} />);
    await userEvent.click(await screen.findByRole('button', { name: /^Should I apply\?/ }));
    expect(await screen.findByText('Used: Resume, The posting')).toBeInTheDocument();
    expect(asked).toEqual({ message: 'Should I apply?', job_id: 5 });
    expect(screen.getByText('The posting')).toBeInTheDocument();
    expect(screen.queryByText(/\[job\]/)).toBeNull();

    // A follow-up continues the same conversation.
    await userEvent.type(screen.getByLabelText('Ask Wera'), 'And the pay?{Enter}');
    await waitFor(() => expect(asked).toEqual({ message: 'And the pay?', thread_id: 9 }));
  });

  it('says why when a question is refused', async () => {
    mockApi({
      'GET /api/assistant/threads': () => ({ threads: [], daily_limit: 30, questions_left: 0, enabled: true }),
      'POST /api/assistant': () => jsonResponse(429, { error: 'you have asked 30 questions in the last 24 hours, the daily limit; try again later' }),
    });
    renderApp(
      <>
        <AssistantChat />
        <Toasts />
      </>,
    );
    expect(await screen.findByText(/0 of 30 questions left today/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Ask Wera'), 'Hi{Enter}');
    expect(await screen.findByText(/the daily limit/)).toBeInTheDocument();
  });
});

describe('answerParts', () => {
  it('turns source tags into parts and keeps the text', () => {
    expect(answerParts('Go fits [resume][job]. Done [nope].')).toEqual([
      { text: 'Go fits' },
      { source: 'resume' },
      { source: 'job' },
      { text: '. Done [nope].' },
    ]);
  });
});

describe('Ask Wera looks like a chat assistant (#376)', () => {
  it('greets the user with a large box and suggestion cards when nothing is asked yet', async () => {
    mockApi({
      'GET /api/auth/me': () => ({ user: { id: 1, email: 'ada@example.com', name: 'Ada Lovelace', is_admin: false, created_at: '' }, avatar_version: null }),
      'GET /api/assistant/threads': () => ({ threads: [], daily_limit: 30, questions_left: 30, enabled: true }),
    });
    renderApp(<AssistantChat />);
    expect(await screen.findByRole('heading', { name: "Hi Ada, what's on your mind?" })).toBeInTheDocument();
    // Named by what it shows (WCAG 2.5.3), not by the question it sends.
    expect(screen.getByRole('button', { name: 'Follow up Applications waiting on a reply' })).toBeInTheDocument();
    expect(screen.getByLabelText('Ask Wera')).toHaveAttribute('rows', '3');
  });

  it('renders answers as formatted text, never as HTML', () => {
    render(<ChatMarkdown text={'## Next steps\n1. **Follow up** with Acme [tracker]\n2. Read `README`\n\n- one\n- <b>two</b>\n\n```\ncode\n```'} />);
    expect(screen.getByRole('heading', { name: 'Next steps' })).toBeInTheDocument();
    expect(screen.getAllByRole('list')).toHaveLength(2);
    expect(screen.getByText('Follow up').tagName).toBe('STRONG');
    expect(screen.getByText('Tracker')).toBeInTheDocument();
    expect(screen.getByText('<b>two</b>')).toBeInTheDocument();
    expect(screen.getByText('code').closest('pre')).not.toBeNull();
  });

  it('stops an answer and asks the same question again on Retry', async () => {
    const asked: string[] = [];
    mockApi({
      'GET /api/assistant/threads': () => ({ threads: [], daily_limit: 30, questions_left: 30, enabled: true }),
      'POST /api/assistant': (init) => {
        asked.push(jsonBody<{ message: string }>(init).message);
        // Never finishes: the user stops it.
        return new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new DOMException('stopped', 'AbortError'))));
      },
    });
    renderApp(<AssistantChat />);
    await userEvent.type(await screen.findByLabelText('Ask Wera'), 'Hi{Enter}');
    await userEvent.click(await screen.findByRole('button', { name: 'Stop' }));
    expect(await screen.findByText('You stopped this answer.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Retry/ }));
    await waitFor(() => expect(asked).toEqual(['Hi', 'Hi']));
  });

  it('copies an answer without its source tags', () => {
    expect(plainAnswer('Yes, apply [job] now [resume].')).toBe('Yes, apply now.');
  });

  it('groups conversations by day', () => {
    const now = new Date('2026-12-02T15:00:00').getTime();
    const t = (id: number, at: string) => ({ id, job_id: null, title: String(id), created_at: at, updated_at: at });
    const groups = groupThreads([t(1, '2026-12-02T09:00:00'), t(2, '2026-12-01T20:00:00'), t(3, '2026-11-28T10:00:00'), t(4, '2026-10-01T10:00:00')], now);
    expect(groups.map((g) => [g.label, g.threads.map((x) => x.id)])).toEqual([
      ['Today', [1]], ['Yesterday', [2]], ['Previous 7 days', [3]], ['Older', [4]],
    ]);
  });
});
