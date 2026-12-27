import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  ArrowUp,
  Check,
  Compass,
  Copy,
  GraduationCap,
  MailCheck,
  PenLine,
  RotateCcw,
  Scale,
  Square,
  Target,
  Trash2,
  UserRound,
  type LucideIcon,
} from 'lucide-react';
import { useMe } from '../api/auth';
import {
  askAssistant,
  plainAnswer,
  SOURCE_LABELS,
  useAssistantThread,
  useAssistantThreads,
  useDeleteThread,
  type AssistantMessage,
  type AssistantSource,
} from '../api/assistant';
import { errorMessage } from '../api/client';
import { toast } from '../lib/toast';
import { ChatMarkdown } from './ChatMarkdown';
import { LogoMark } from './Logo';

/** One answer, formatted, with the data it names shown as small labels. */
export function AnswerText({ text }: { text: string }) {
  return <ChatMarkdown text={text} />;
}

function Sources({ sources }: { sources: AssistantSource[] }) {
  if (!sources.length) return <span>General advice: not from your data.</span>;
  return <span>Used: {sources.map((s) => SOURCE_LABELS[s]).join(', ')}</span>;
}

interface Starter {
  icon: LucideIcon;
  title: string;
  note: string;
  /** What is asked; one ending in ": " is put in the box to finish instead. */
  prompt: string;
}

const GENERAL_STARTERS: Starter[] = [
  { icon: MailCheck, title: 'Follow up', note: 'Applications waiting on a reply', prompt: 'Which of my applications should I follow up on?' },
  { icon: Compass, title: 'Roles that fit me', note: 'From your profile and resume', prompt: 'What roles fit my profile best?' },
  { icon: UserRound, title: 'Recruiter summary', note: 'A short pitch you can paste', prompt: 'Draft a short summary of me for a recruiter' },
  { icon: GraduationCap, title: 'Interview prep', note: 'What to prepare next', prompt: 'What should I prepare for my next interview?' },
];
const JOB_STARTERS: Starter[] = [
  { icon: Scale, title: 'Should I apply?', note: 'Weighs the posting against you', prompt: 'Should I apply?' },
  { icon: Target, title: 'Position myself', note: 'What to lead with', prompt: 'How do I position myself for this role?' },
  { icon: Compass, title: 'My gaps', note: 'And how to cover them', prompt: 'What are my gaps for this job?' },
  { icon: PenLine, title: 'Rewrite an answer', note: 'Paste an answer to improve', prompt: 'Rewrite this answer: ' },
];

/** Copy the answer, as plain text. */
function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={done ? 'Copied' : 'Copy answer'}
      title={done ? 'Copied' : 'Copy'}
      onClick={() => {
        void navigator.clipboard?.writeText(plainAnswer(text)).then(
          () => {
            setDone(true);
            setTimeout(() => setDone(false), 1500);
          },
          () => toast.error('Could not copy'),
        );
      }}
      className="rounded-md p-1 text-faint transition-colors hover:bg-surface-2 hover:text-text"
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
    </button>
  );
}

/** Wera's side of the conversation: no bubble, a small mark, formatted text. */
function Answer({ children, footer, live }: { children: ReactNode; footer?: ReactNode; live?: boolean }) {
  return (
    <div className="group/answer flex gap-3">
      <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-full border border-border bg-surface" aria-hidden="true">
        <LogoMark size={15} />
      </span>
      <div className="min-w-0 flex-1" aria-live={live ? 'polite' : undefined}>
        {children}
        {footer && <div className="mt-2 flex min-h-6 flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-faint">{footer}</div>}
      </div>
    </div>
  );
}

function Question({ text }: { text: string }) {
  return <div className="ml-auto w-fit max-w-[85%] rounded-3xl bg-surface-2 px-4 py-2.5 text-[15px] leading-relaxed whitespace-pre-wrap text-text">{text}</div>;
}

/**
 * Ask Wera: a conversation grounded on the user's own data, laid out like
 * the chat assistants people know (#376). With jobId it is about that job
 * and picks up the latest conversation about it; with threadId it shows
 * that conversation. Answers stream in as they are written.
 */
export function AssistantChat({
  jobId,
  threadId: initialThread = null,
  onThread,
  className,
}: {
  jobId?: number;
  threadId?: number | null;
  onThread?: (id: number | null) => void;
  className?: string;
}) {
  const qc = useQueryClient();
  const threads = useAssistantThreads(jobId);
  const me = useMe().data;
  // A job's chat continues its latest conversation.
  const [threadId, setThreadId] = useState<number | null>(initialThread);
  const [picked, setPicked] = useState(initialThread != null);
  if (!picked && jobId && threads.data) {
    setPicked(true);
    setThreadId(threads.data.threads[0]?.id ?? null);
  }
  const [shownFor, setShownFor] = useState(initialThread);
  const thread = useAssistantThread(threadId);
  const remove = useDeleteThread();
  const [text, setText] = useState('');
  const [pending, setPending] = useState<{ question: string; answer: string } | null>(null);
  /** The last question when its answer was stopped or failed: Retry asks it again. */
  const [failed, setFailed] = useState<{ question: string; stopped: boolean } | null>(null);
  if (shownFor !== initialThread) {
    setShownFor(initialThread);
    // The conversation a first question just started is already here, with
    // its answer still coming in. Any other one starts clean.
    if (initialThread !== threadId) {
      setThreadId(initialThread);
      setPending(null);
      setFailed(null);
      setText('');
    }
  }
  /** The question being answered, and the conversation it belongs to. */
  const running = useRef<{ abort: AbortController; thread: number | null } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  useEffect(() => () => running.current?.abort.abort(), []);
  // Another conversation was opened: the answer to this one stops.
  useEffect(() => {
    if (jobId || !running.current || running.current.thread === initialThread) return;
    running.current.abort.abort();
    running.current = null;
  }, [initialThread, jobId]);

  const stored: AssistantMessage[] = thread.data?.messages ?? [];
  // The server keeps a question before it answers: shown once, as the one being answered.
  const last = stored[stored.length - 1];
  const messages = pending && last?.role === 'user' && last.content === pending.question ? stored.slice(0, -1) : stored;
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [messages.length, pending?.answer]);

  const left = threads.data?.questions_left;
  const enabled = threads.data?.enabled !== false;
  const compact = jobId != null;

  const ask = async (question: string) => {
    const q = question.trim();
    if (!q || pending) return;
    setText('');
    setFailed(null);
    setPending({ question: q, answer: '' });
    const run = { abort: new AbortController(), thread: threadId };
    running.current = run;
    // Whether this question is still the one on screen.
    const current = () => running.current === run;
    let id = threadId;
    try {
      await askAssistant(
        { message: q, ...(id ? { thread_id: id } : jobId ? { job_id: jobId } : {}) },
        {
          onThread: (t) => {
            if (!current()) return;
            id = t.thread_id;
            run.thread = id;
            if (t.thread_id !== threadId) {
              setThreadId(t.thread_id);
              onThread?.(t.thread_id);
            }
          },
          onDelta: (d) => current() && setPending((p) => p && { ...p, answer: p.answer + d }),
        },
        run.abort.signal,
      );
    } catch (e) {
      const stopped = (e as Error).name === 'AbortError';
      if (!current()) return;
      if (!stopped) toast.error(errorMessage(e));
      setFailed({ question: q, stopped });
    } finally {
      await Promise.all([
        id != null ? qc.invalidateQueries({ queryKey: ['assistant', 'thread', id] }) : null,
        qc.invalidateQueries({ queryKey: ['assistant', 'threads'] }),
      ]);
      if (current()) {
        running.current = null;
        setPending(null);
      }
    }
  };
  const stop = () => running.current?.abort.abort();

  const starters = compact ? JOB_STARTERS : GENERAL_STARTERS;
  const empty = messages.length === 0 && !pending && !failed;
  const firstName = me?.name?.split(/\s+/)[0];
  const lastAnswer = [...messages].reverse().find((m) => m.role === 'assistant')?.id;

  const composer = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void ask(text);
      }}
      className="w-full"
    >
      <div
        className={clsx(
          'rounded-3xl border border-border bg-surface shadow-card transition-colors focus-within:border-accent/50',
          empty && !compact ? 'px-5 pt-4 pb-3' : 'px-4 pt-3 pb-2.5',
        )}
      >
        <textarea
          ref={input}
          aria-label="Ask Wera"
          value={text}
          maxLength={2000}
          rows={empty && !compact ? 3 : 1}
          disabled={!enabled}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              void ask(text);
            }
          }}
          placeholder={enabled ? (compact ? 'Ask about this job' : 'Ask Wera anything about your search') : 'Ask Wera is not available on this server'}
          className="max-h-48 min-h-[1.75rem] w-full resize-none bg-transparent text-[15px] leading-relaxed text-text outline-none placeholder:text-faint [field-sizing:content]"
        />
        <div className="mt-1 flex items-center justify-between gap-2">
          <span className="truncate text-[11px] text-faint">
            {compact ? 'Uses this posting, your profile and resume' : 'Uses your profile, resume and tracker'}
          </span>
          {pending ? (
            <button type="button" onClick={stop} aria-label="Stop" title="Stop" className="rounded-full bg-text p-2 text-bg transition-opacity hover:opacity-85">
              <Square className="size-3.5 fill-current" />
            </button>
          ) : (
            <button
              type="submit"
              aria-label="Send"
              title="Send (Enter)"
              disabled={!text.trim() || !enabled}
              className="rounded-full bg-accent p-2 text-bg transition-colors hover:bg-accent/85 disabled:bg-surface-2 disabled:text-faint"
            >
              <ArrowUp className="size-4" />
            </button>
          )}
        </div>
      </div>
      <div className="mt-2 flex items-center justify-center gap-3 text-center text-[11px] text-faint">
        <span>
          {left != null && threads.data?.daily_limit ? `${left} of ${threads.data.daily_limit} questions left today. ` : ''}Wera can be wrong: check what matters.
        </span>
        {threadId != null && messages.length > 0 && (
          <button
            type="button"
            onClick={() =>
              remove.mutate(threadId, {
                onSuccess: () => {
                  setThreadId(null);
                  onThread?.(null);
                },
                onError: (e) => toast.error(errorMessage(e)),
              })
            }
            className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap hover:text-bad"
          >
            <Trash2 className="size-3" /> Delete conversation
          </button>
        )}
      </div>
    </form>
  );

  const starterCards = (
    <div className={clsx('grid gap-2', compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4')}>
      {starters.map((s) => (
        <button
          key={s.title}
          type="button"
          disabled={!enabled}
          onClick={() => {
            if (s.prompt.endsWith(': ')) {
              setText(s.prompt);
              input.current?.focus();
            } else void ask(s.prompt);
          }}
          className="flex items-start gap-2.5 rounded-2xl border border-border bg-surface p-3 text-left transition-colors hover:border-accent/40 hover:bg-surface-2/60 disabled:opacity-50"
        >
          <s.icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <span className="min-w-0">
            <span className="block text-[13px] font-medium text-text">{s.title}</span>{' '}
            <span className="block text-xs text-muted">{s.note}</span>
          </span>
        </button>
      ))}
    </div>
  );

  if (empty) {
    return (
      <div className={clsx('flex min-h-0 flex-col', compact ? 'gap-4' : 'items-center justify-center gap-6 px-1', className)}>
        <div className={clsx(compact ? '' : 'text-center')}>
          <h2 className={clsx('font-semibold tracking-[-0.02em] text-text', compact ? 'text-base' : 'text-2xl sm:text-3xl')}>
            {compact ? 'Ask about this job' : firstName ? `Hi ${firstName}, what's on your mind?` : "What's on your mind?"}
          </h2>
          {!compact && <p className="mt-2 text-sm text-muted">Answers come from your own profile, resume and tracker, and say which they used.</p>}
        </div>
        <div className={clsx('w-full', compact ? '' : 'max-w-3xl')}>{composer}</div>
        <div className={clsx('w-full', compact ? '' : 'max-w-3xl')}>{starterCards}</div>
      </div>
    );
  }

  return (
    <div className={clsx('flex min-h-0 flex-col', className)}>
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={clsx('mx-auto w-full space-y-6 pb-6', compact ? '' : 'max-w-3xl px-1 pt-2')}>
          {messages.map((m) =>
            m.role === 'user' ? (
              <Question key={m.id} text={m.content} />
            ) : (
              <Answer
                key={m.id}
                footer={
                  <>
                    <span className={clsx('flex items-center gap-0.5 transition-opacity', m.id !== lastAnswer && 'opacity-0 group-hover/answer:opacity-100 focus-within:opacity-100')}>
                      <CopyButton text={m.content} />
                    </span>
                    <Sources sources={m.sources} />
                  </>
                }
              >
                <AnswerText text={m.content} />
              </Answer>
            ),
          )}
          {pending && (
            <>
              <Question text={pending.question} />
              <Answer live>
                {pending.answer ? (
                  <div className="chat-streaming">
                    <AnswerText text={pending.answer} />
                  </div>
                ) : (
                  <span className="chat-thinking inline-block pt-1 text-sm text-muted">Reading your data…</span>
                )}
              </Answer>
            </>
          )}
          {failed && !pending && (
            <Answer>
              <div role="status" className="flex flex-wrap items-center gap-2 text-sm text-muted">
                {failed.stopped ? 'You stopped this answer.' : 'This answer did not come through.'}
                <button
                  type="button"
                  onClick={() => void ask(failed.question)}
                  className="inline-flex items-center gap-1 rounded-full border border-border px-2.5 py-1 text-xs font-medium text-text hover:border-accent/40"
                >
                  <RotateCcw className="size-3" /> Retry
                </button>
              </div>
            </Answer>
          )}
          <div ref={end} />
        </div>
      </div>
      <div className={clsx('mx-auto w-full pt-2', compact ? '' : 'max-w-3xl')}>{composer}</div>
    </div>
  );
}
