// Ask Wera: conversations grounded on the user's own data, the general
// ones and those started from a job, with the list to go back to them.
// Laid out like the chat assistants people know (#376): history on the
// left by day, the conversation in a centred column, the box at the bottom.
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import clsx from 'clsx';
import { MessagesSquare, SquarePen } from 'lucide-react';
import { groupThreads, useAssistantThreads, useDeleteAllThreads } from '../api/assistant';
import { errorMessage } from '../api/client';
import { AssistantChat } from '../components/AssistantChat';
import { toast } from '../lib/toast';
import { useDocumentTitle } from '../lib/useDocumentTitle';

export default function AskPage() {
  useDocumentTitle('Ask Wera');
  const [params, setParams] = useSearchParams();
  const id = Number(params.get('thread')) || null;
  const threads = useAssistantThreads();
  const clear = useDeleteAllThreads();
  const [listOpen, setListOpen] = useState(false);
  const open = (t: number | null) => {
    setParams(t ? { thread: String(t) } : {}, { replace: true });
    setListOpen(false);
  };
  const list = threads.data?.threads ?? [];

  return (
    <div className="-mt-2 flex h-[calc(100dvh-6.5rem)] gap-6 pb-2">
      <h1 className="sr-only">Ask Wera</h1>
      <nav
        aria-label="Conversations"
        className={clsx(
          'flex min-h-0 w-60 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border pr-3',
          // On a phone the list is a panel over the chat, opened from the button above it.
          'max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-40 max-md:w-72 max-md:bg-bg max-md:p-4 max-md:shadow-card',
          !listOpen && 'max-md:hidden',
        )}
      >
        <button
          type="button"
          onClick={() => open(null)}
          className={clsx(
            'mb-3 inline-flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm font-medium transition-colors',
            id == null ? 'bg-accent/10 text-accent' : 'text-text hover:bg-surface-2',
          )}
        >
          <SquarePen className="size-4" /> New chat
        </button>
        {groupThreads(list).map((g) => (
          <div key={g.label} className="mb-3">
            <div className="px-2.5 pb-1 text-[11px] font-medium text-faint">{g.label}</div>
            {g.threads.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => open(t.id)}
                aria-current={t.id === id ? 'true' : undefined}
                className={clsx(
                  'block w-full truncate rounded-lg px-2.5 py-1.5 text-left text-[13px] transition-colors',
                  t.id === id ? 'bg-surface-2 text-text' : 'text-muted hover:bg-surface-2/60 hover:text-text',
                )}
                title={t.title}
              >
                {t.title}
              </button>
            ))}
          </div>
        ))}
        {list.length > 0 && (
          <button
            type="button"
            onClick={() => {
              if (!window.confirm('Delete all your conversations with Wera?')) return;
              clear.mutate(undefined, { onSuccess: () => open(null), onError: (e) => toast.error(errorMessage(e)) });
            }}
            className="mt-auto px-2.5 pt-3 text-left text-[11px] text-faint hover:text-bad"
          >
            Delete all conversations
          </button>
        )}
      </nav>
      {listOpen && <button type="button" aria-label="Close conversations" onClick={() => setListOpen(false)} className="fixed inset-0 z-30 bg-black/30 md:hidden" />}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <div className="mb-2 flex items-center gap-2 md:hidden">
          <button
            type="button"
            onClick={() => setListOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted"
          >
            <MessagesSquare className="size-3.5" /> Conversations
          </button>
          {id != null && (
            <button type="button" onClick={() => open(null)} className="inline-flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-muted">
              <SquarePen className="size-3.5" /> New chat
            </button>
          )}
        </div>
        <AssistantChat key={id ?? 'new'} threadId={id} onThread={open} className="min-h-0 flex-1" />
      </div>
    </div>
  );
}
