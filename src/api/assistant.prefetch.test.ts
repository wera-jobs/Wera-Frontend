import { QueryClient } from '@tanstack/react-query';
import { describe, expect, it } from 'vitest';
import { mockApi } from '../test/render';
import { prefetchAssistant } from './assistant';

describe('prefetchAssistant', () => {
  it('loads the conversation list and asks the server to warm up, before Ask Wera is opened', async () => {
    const qc = new QueryClient();
    const fetchMock = mockApi({
      'GET /api/assistant/threads': () => ({ threads: [], enabled: true, questions_left: 30 }),
      'POST /api/assistant/warm': () => undefined,
    });
    await prefetchAssistant(qc);
    expect(qc.getQueryData(['assistant', 'threads', null])).toMatchObject({ enabled: true });
    expect(fetchMock.mock.calls.map(([u, i]) => `${i?.method ?? 'GET'} ${u as string}`)).toContain('POST /api/assistant/warm');
  });

  it('does not fail when the warm-up does', async () => {
    const qc = new QueryClient();
    mockApi({ 'GET /api/assistant/threads': () => ({ threads: [] }) });
    await expect(prefetchAssistant(qc)).resolves.toBeDefined();
  });
});
