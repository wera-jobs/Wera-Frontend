import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { mockApi, renderApp } from '../test/render';
import AskPage from './AskPage';

const thread = (id: number, title: string) => ({ id, job_id: null, title, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
const message = (id: number, role: 'user' | 'assistant', content: string) => ({ id, role, content, sources: [], created_at: '' });

/** An answer sent event by event, as the test lets it through. */
function liveAnswer() {
  let out!: ReadableStreamDefaultController<Uint8Array>;
  const signal: { current?: AbortSignal | null } = {};
  const body = new ReadableStream<Uint8Array>({ start: (c) => void (out = c) });
  return {
    signal,
    respond: (init?: RequestInit) => {
      signal.current = init?.signal;
      init?.signal?.addEventListener('abort', () => out.error(new DOMException('stopped', 'AbortError')));
      return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
    },
    send: (event: string, data: unknown) => out.enqueue(new TextEncoder().encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)),
    end: () => out.close(),
  };
}

describe('Ask Wera page (#441)', () => {
  it('shows the first answer of a new conversation to its end', async () => {
    const answer = liveAnswer();
    const saved: ReturnType<typeof message>[] = [];
    mockApi({
      'GET /api/assistant/threads': () => ({ threads: saved.length ? [thread(9, 'What fits me')] : [], daily_limit: 30, questions_left: 30, enabled: true }),
      'GET /api/assistant/threads/9': () => ({ thread: thread(9, 'What fits me'), messages: saved }),
      'POST /api/assistant': (init) => (saved.push(message(1, 'user', 'What fits me?')), answer.respond(init)),
    });
    renderApp(<AskPage />, { path: '/ask' });
    await userEvent.type(await screen.findByLabelText('Ask Wera'), 'What fits me?{Enter}');
    answer.send('thread', { thread_id: 9, title: 'What fits me', job_id: null });
    answer.send('delta', { text: 'Platform roles' });
    expect(await screen.findByText('Platform roles')).toBeInTheDocument();
    // The question is saved by now, and still shown once.
    await waitFor(() => expect(screen.getAllByText('What fits me?')).toHaveLength(1));
    expect(answer.signal.current?.aborted).toBe(false);
    answer.send('delta', { text: ' suit you.' });
    expect(await screen.findByText('Platform roles suit you.')).toBeInTheDocument();
    saved.push(message(2, 'assistant', 'Platform roles suit you.'));
    answer.end();
    expect(await screen.findByRole('button', { name: 'Copy answer' })).toBeInTheDocument();
    expect(screen.getAllByText('Platform roles suit you.')).toHaveLength(1);
  });

  it('stops the answer when another conversation is opened, and shows none of it there', async () => {
    const answer = liveAnswer();
    mockApi({
      'GET /api/assistant/threads': () => ({ threads: [thread(5, 'Older chat')], daily_limit: 30, questions_left: 30, enabled: true }),
      'GET /api/assistant/threads/5': () => ({ thread: thread(5, 'Older chat'), messages: [message(1, 'user', 'Hello'), message(2, 'assistant', 'Hi there')] }),
      'GET /api/assistant/threads/9': () => ({ thread: thread(9, 'New'), messages: [] }),
      'POST /api/assistant': (init) => answer.respond(init),
    });
    renderApp(<AskPage />, { path: '/ask' });
    await userEvent.type(await screen.findByLabelText('Ask Wera'), 'Long one{Enter}');
    answer.send('thread', { thread_id: 9, title: 'New', job_id: null });
    answer.send('delta', { text: 'Starting' });
    await screen.findByText('Starting');
    await userEvent.click(screen.getByRole('button', { name: 'Older chat' }));
    expect(await screen.findByText('Hi there')).toBeInTheDocument();
    expect(answer.signal.current?.aborted).toBe(true);
    expect(screen.queryByText('Starting')).toBeNull();
    expect(screen.queryByText('You stopped this answer.')).toBeNull();
    expect(screen.getByRole('button', { name: 'Send' })).toBeInTheDocument();
  });
});
