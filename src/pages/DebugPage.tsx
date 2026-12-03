// Debug a codebase (#351): the workspace for one attempt. Files on the left,
// the editor in the middle, the brief, the tests and the hints on the right,
// and a timer that submits when it runs out. Full screen, like the tools
// real interviews use.
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowLeft, Check, Clock, FilePlus, FileText, Lightbulb, LoaderCircle, Lock, Mail, MessageCircleQuestion, Play, Send, X } from 'lucide-react';
import { errorMessage } from '../api/client';
import {
  askDebug,
  runDebugTests,
  saveDebugFiles,
  takeDebugHint,
  useDebugAttempt,
  useSubmitDebug,
  type DebugAttempt,
  type DebugChat,
  type DebugHint,
  type DebugRun,
} from '../api/debug';
import { DebugReportView } from '../components/interview/DebugReport';
import { Modal } from '../components/Modal';
import { ErrorState } from '../components/States';
import { useDocumentTitle } from '../lib/useDocumentTitle';
import { toast } from '../lib/toast';

const CodeEditor = lazy(() => import('../components/interview/CodeEditor'));

type Side = 'brief' | 'tests' | 'hints';

function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Folders first, then files, each sorted; README first of all. */
function sortFiles(paths: string[]) {
  return [...paths].sort((a, b) => {
    if (a === 'README.md') return -1;
    if (b === 'README.md') return 1;
    const da = a.includes('/'), db = b.includes('/');
    if (da !== db) return da ? -1 : 1;
    return a.localeCompare(b);
  });
}

function Brief({ a }: { a: DebugAttempt }) {
  return (
    <div className="space-y-4">
      <article className="rounded-xl border border-border bg-surface p-3.5">
        <div className="flex items-center gap-2 text-[11px] text-faint">
          <Mail className="size-3.5" /> {a.brief.from}
        </div>
        <h2 className="mt-1 text-sm font-semibold text-text">{a.brief.subject}</h2>
        <p className="mt-2 text-[13px] leading-relaxed whitespace-pre-wrap text-muted">{a.brief.body}</p>
      </article>
      <div className="rounded-xl border border-dashed border-border p-3 text-xs leading-relaxed text-muted">
        <p className="font-medium text-text">How this works</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4">
          <li>Fix the bugs so the tests pass. <span className="font-mono">README.md</span> has the endpoints.</li>
          <li>Shipped test files are locked; add your own test files next to them.</li>
          <li>Hidden tests also run. You see them only in the report, after you submit.</li>
          <li>Hints cost points from {a.hint_budget}. The assistant explains; it never writes the fix.</li>
        </ul>
      </div>
    </div>
  );
}

function Tests({ run, running }: { run: DebugRun | null; running: boolean }) {
  if (running && !run) return <p className="flex items-center gap-2 text-sm text-muted"><LoaderCircle className="size-4 animate-spin" /> Running the tests…</p>;
  if (!run) return <p className="text-sm text-muted">Press Run tests (Ctrl+Enter) to see which tests pass.</p>;
  return (
    <div className={clsx('space-y-3', running && 'opacity-60')}>
      <p className="text-sm font-medium text-text" role="status">
        {run.timed_out ? 'The run took too long and was stopped. ' : ''}
        {run.passed} of {run.total} tests pass
      </p>
      <ul className="space-y-1.5">
        {run.tests.map((t, i) => (
          <li key={i} className="rounded-lg border border-border bg-surface px-2.5 py-2">
            <div className="flex items-start gap-2 text-[13px]">
              {t.passed ? <Check className="mt-0.5 size-3.5 shrink-0 text-good" aria-label="Passed" /> : <X className="mt-0.5 size-3.5 shrink-0 text-bad" aria-label="Failed" />}
              <span className="min-w-0 text-text">{t.name}</span>
            </div>
            {!t.passed && t.message && (
              <pre className="mt-1.5 max-h-40 overflow-auto rounded bg-surface-2 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted">{t.message}</pre>
            )}
          </li>
        ))}
      </ul>
      {run.output.trim() && (
        <details>
          <summary className="cursor-pointer text-xs font-medium text-muted">Output</summary>
          <pre className="mt-1.5 max-h-60 overflow-auto rounded bg-surface-2 p-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted">{run.output}</pre>
        </details>
      )}
    </div>
  );
}

function Hints({ a, hints, chat, points, onHint, onAsk, busy }: {
  a: DebugAttempt;
  hints: DebugHint[];
  chat: DebugChat[];
  points: number;
  onHint: (bug: string) => void;
  onAsk: (q: string) => Promise<boolean>;
  busy: string | null;
}) {
  const [q, setQ] = useState('');
  const left = a.hint_budget - points;
  return (
    <div className="space-y-4">
      <p className="text-xs text-muted">
        <span className="font-semibold text-text">{left}</span> of {a.hint_budget} points left. A hint costs its level (1, 2, then 3); a question costs 1.
      </p>
      <ul className="space-y-2" aria-label="Complaints">
        {a.complaints.map((c, i) => {
          const mine = hints.filter((h) => h.bug === c.id).sort((x, y) => x.level - y.level);
          const nextLevel = mine.length + 1;
          return (
            <li key={c.id} className="rounded-xl border border-border bg-surface p-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-faint tabular-nums">{i + 1}</span>
                <span className="min-w-0 flex-1 text-[13px] text-text">{c.title}</span>
                {nextLevel <= 3 && (
                  <button
                    type="button"
                    disabled={busy != null || left < nextLevel}
                    onClick={() => onHint(c.id)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-muted hover:border-accent/40 hover:text-text disabled:opacity-50"
                  >
                    {busy === c.id ? <LoaderCircle className="size-3 animate-spin" /> : <Lightbulb className="size-3" />}
                    Hint {nextLevel} · {nextLevel} pt
                  </button>
                )}
              </div>
              {mine.map((h) => (
                <p key={h.level} className="mt-1.5 rounded-lg bg-warn/8 px-2.5 py-1.5 text-[12px] leading-relaxed text-text">
                  <span className="font-medium text-warn">Hint {h.level}:</span> {h.text}
                </p>
              ))}
            </li>
          );
        })}
      </ul>
      {a.ai && (
        <div className="space-y-2">
          <h3 className="flex items-center gap-1.5 text-xs font-semibold text-text"><MessageCircleQuestion className="size-3.5" /> Ask the assistant</h3>
          {chat.map((c, i) => (
            <div key={i} className="space-y-1.5">
              <p className="ml-auto w-fit max-w-[90%] rounded-2xl bg-surface-2 px-3 py-1.5 text-[13px] text-text">{c.question}</p>
              <p className="text-[13px] leading-relaxed text-muted">{c.answer}</p>
            </div>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onAsk(q).then((ok) => ok && setQ(''));
            }}
            className="flex items-end gap-2 rounded-2xl border border-border bg-surface px-3 py-2 focus-within:border-accent/50"
          >
            <textarea
              aria-label="Ask the assistant"
              value={q}
              rows={2}
              maxLength={1000}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Explain a failure, a function or a concept"
              className="min-h-10 flex-1 resize-none bg-transparent text-[13px] outline-none placeholder:text-faint"
            />
            <button type="submit" aria-label="Ask" disabled={!q.trim() || busy != null || left < 1} className="rounded-full bg-accent p-1.5 text-bg disabled:bg-surface-2 disabled:text-faint">
              {busy === 'ask' ? <LoaderCircle className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}

function Workspace({ a }: { a: DebugAttempt }) {
  useDocumentTitle(`${a.project.title} · debugging`);
  const [files, setFiles] = useState<Record<string, string>>(a.files);
  // The README first: it has the endpoints and the rules the code should follow.
  const [open, setOpen] = useState(() => (a.files['README.md'] != null ? 'README.md' : sortFiles(Object.keys(a.files))[0] ?? ''));
  const [side, setSide] = useState<Side>('brief');
  const [run, setRun] = useState<DebugRun | null>(null);
  const [running, setRunning] = useState(false);
  const [hints, setHints] = useState(a.hints);
  const [chat, setChat] = useState(a.chat);
  const [points, setPoints] = useState(a.hint_points);
  const [busy, setBusy] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [notes, setNotes] = useState('');
  const submit = useSubmitDebug(a.id);
  const locked = useMemo(() => new Set(a.locked), [a.locked]);
  // What runs, saves and submits read: always the latest files, even from a timer.
  const filesRef = useRef(files);
  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  // The timer counts against the server's clock.
  const [skew] = useState(() => new Date(a.now).getTime() - Date.now());
  const deadline = new Date(a.deadline).getTime();
  const [now, setNow] = useState(() => Date.now() + skew);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now() + skew), 1000);
    return () => clearInterval(t);
  }, [skew]);
  const left = deadline - now;

  // Save as the user types (a moment after they stop), so a reload loses nothing.
  const dirty = useRef(false);
  useEffect(() => {
    if (!dirty.current) return;
    const t = setTimeout(() => {
      saveDebugFiles(a.id, filesRef.current).catch(() => {});
      dirty.current = false;
    }, 1500);
    return () => clearTimeout(t);
  }, [files, a.id]);

  const edit = useCallback((v: string) => {
    dirty.current = true;
    setFiles((f) => ({ ...f, [open]: v }));
  }, [open]);

  const doRun = useCallback(async () => {
    if (running) return;
    setRunning(true);
    setSide('tests');
    try {
      setRun(await runDebugTests(a.id, filesRef.current));
      dirty.current = false;
    } catch (e) {
      toast.error(errorMessage(e, 'The tests could not run'));
    } finally {
      setRunning(false);
    }
  }, [a.id, running]);

  const doSubmit = useCallback(() => {
    submit.mutate({ files: filesRef.current, notes }, { onError: (e) => toast.error(errorMessage(e, 'Could not submit')) });
  }, [submit, notes]);

  // Time's up: submit what is there.
  const autoSent = useRef(false);
  useEffect(() => {
    if (left <= 0 && !autoSent.current && !submit.isPending) {
      autoSent.current = true;
      submit.mutate({ files: filesRef.current, notes });
    }
  }, [left, submit, notes]);

  const hint = async (bug: string) => {
    setBusy(bug);
    try {
      const r = await takeDebugHint(a.id, bug);
      setHints((h) => [...h, r.hint]);
      setPoints(r.hint_points);
    } catch (e) {
      toast.error(errorMessage(e, 'Could not get a hint'));
    } finally {
      setBusy(null);
    }
  };
  const ask = async (q: string) => {
    setBusy('ask');
    try {
      const r = await askDebug(a.id, q);
      setChat((c) => [...c, r.chat]);
      setPoints(r.hint_points);
      return true;
    } catch (e) {
      toast.error(errorMessage(e, 'The assistant did not answer'));
      return false;
    } finally {
      setBusy(null);
    }
  };
  const newFile = () => {
    const dir = a.stack.id === 'django' ? 'tests/' : 'test/';
    const name = window.prompt(`New file (your own tests go in ${dir})`, a.stack.id === 'django' ? `${dir}test_mine.py` : `${dir}mine.test.js`);
    const path = name?.trim().replace(/^\/+/, '');
    if (!path) return;
    if (files[path] != null) return setOpen(path);
    if (!/^[\w./-]+$/.test(path) || path.split('/').some((p) => p === '..' || p === '.' || !p)) {
      toast.error('Use letters, numbers, dots, dashes and slashes');
      return;
    }
    dirty.current = true;
    setFiles((f) => ({ ...f, [path]: '' }));
    setOpen(path);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        e.preventDefault();
        void doRun();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doRun]);

  const paths = sortFiles(Object.keys(files));
  const late = left < 5 * 60_000;
  return (
    <div className="flex h-dvh flex-col bg-bg text-text">
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2.5">
        <Link to="/interview?tab=debug" className="inline-flex items-center gap-1 text-xs text-muted hover:text-text">
          <ArrowLeft className="size-3.5" /> Practice
        </Link>
        <div className="min-w-0">
          <h1 className="truncate text-sm font-semibold">{a.project.title}</h1>
          <p className="text-[11px] text-faint">{a.stack.label}</p>
        </div>
        <span
          role="timer"
          aria-label={`${clock(left)} left`}
          className={clsx('ml-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-mono text-sm tabular-nums', late ? 'bg-bad/10 text-bad' : 'bg-surface-2 text-text')}
        >
          <Clock className="size-3.5" /> {clock(left)}
        </span>
        <button
          type="button"
          onClick={() => void doRun()}
          disabled={running}
          title="Run tests (Ctrl+Enter)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold hover:border-accent/40 disabled:opacity-60"
        >
          {running ? <LoaderCircle className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Run tests
        </button>
        <button
          type="button"
          onClick={() => setSubmitting(true)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg hover:bg-accent/85"
        >
          Submit
        </button>
      </header>

      <div className="flex min-h-0 flex-1 max-lg:flex-col">
        <nav aria-label="Files" className="flex shrink-0 flex-col border-border lg:w-56 lg:border-r max-lg:max-h-36 max-lg:border-b">
          <div className="flex items-center justify-between px-3 pt-3 pb-1.5">
            <span className="text-[11px] font-semibold tracking-wide text-faint uppercase">Files</span>
            <button type="button" onClick={newFile} aria-label="New file" title="New file" className="rounded p-1 text-faint hover:bg-surface-2 hover:text-text">
              <FilePlus className="size-3.5" />
            </button>
          </div>
          <ul className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2">
            {paths.map((p) => (
              <li key={p}>
                <button
                  type="button"
                  onClick={() => setOpen(p)}
                  aria-current={p === open ? 'true' : undefined}
                  className={clsx(
                    'flex w-full items-center gap-1.5 rounded-md px-2 py-1 text-left font-mono text-[12px]',
                    p === open ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-surface-2 hover:text-text',
                  )}
                >
                  {locked.has(p) ? <Lock className="size-3 shrink-0" aria-hidden="true" /> : <FileText className="size-3 shrink-0" aria-hidden="true" />}
                  <span className="truncate">{p}</span>
                  {locked.has(p) && <span className="sr-only"> (locked)</span>}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <main className="flex min-h-0 min-w-0 flex-1 flex-col max-lg:min-h-[50dvh]">
          <div className="flex items-center gap-2 border-b border-border px-3 py-1.5 font-mono text-[12px] text-muted">
            {open}
            {locked.has(open) && <span className="rounded bg-surface-2 px-1.5 font-sans text-[10px] text-faint">locked: put back as shipped on every run</span>}
          </div>
          <div className="min-h-0 flex-1">
            <Suspense fallback={<div className="p-4 text-sm text-muted">Loading the editor…</div>}>
              <CodeEditor key={open} path={open} value={files[open] ?? ''} readOnly={locked.has(open)} onChange={edit} onRun={() => void doRun()} />
            </Suspense>
          </div>
        </main>

        <aside aria-label="Brief, tests and hints" className="flex shrink-0 flex-col border-border lg:w-[24rem] lg:border-l max-lg:border-t">
          <div role="tablist" aria-label="Panel" className="flex gap-4 border-b border-border px-4">
            {(['brief', 'tests', 'hints'] as const).map((s) => (
              <button
                key={s}
                role="tab"
                aria-selected={side === s}
                onClick={() => setSide(s)}
                className={clsx('-mb-px border-b-2 py-2 text-xs font-medium capitalize', side === s ? 'border-accent text-text' : 'border-transparent text-muted hover:text-text')}
              >
                {s}
                {s === 'tests' && run && <span className="ml-1 text-faint tabular-nums">{run.passed}/{run.total}</span>}
              </button>
            ))}
          </div>
          <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto p-4">
            {side === 'brief' && <Brief a={a} />}
            {side === 'tests' && <Tests run={run} running={running} />}
            {side === 'hints' && <Hints a={a} hints={hints} chat={chat} points={points} onHint={(b) => void hint(b)} onAsk={ask} busy={busy} />}
          </div>
        </aside>
      </div>

      {submitting && (
        <Modal
          title="Submit your work?"
          onClose={() => setSubmitting(false)}
          as="form"
          width="max-w-lg"
          onSubmit={(e) => {
            e.preventDefault();
            doSubmit();
          }}
        >
          <p className="text-sm text-muted">The tests run one last time, hidden ones included, and you get your report. You can't change the code after this.</p>
          <label className="mt-4 block text-xs font-medium text-text" htmlFor="debug-notes">
            What did you find and fix? (optional)
          </label>
          <textarea
            id="debug-notes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            rows={5}
            maxLength={5000}
            placeholder="One line per bug: what was wrong and how you fixed it"
            className="mt-1.5 w-full rounded-lg border border-border bg-surface-2 px-3 py-2 text-[13px] leading-relaxed"
          />
          <div className="mt-4 flex justify-end gap-2">
            <button type="button" onClick={() => setSubmitting(false)} className="rounded-lg border border-border px-3 py-1.5 text-xs font-medium">
              Keep working
            </button>
            <button type="submit" disabled={submit.isPending} className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg disabled:opacity-60">
              {submit.isPending && <LoaderCircle className="size-3.5 animate-spin" />} Submit and see the report
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

export default function DebugPage() {
  const id = Number(useParams().id);
  const q = useDebugAttempt(id);
  if (q.isLoading) {
    return <div className="flex h-dvh items-center justify-center text-sm text-muted"><LoaderCircle className="mr-2 size-4 animate-spin" /> Loading the project…</div>;
  }
  if (q.isError || !q.data) {
    return <div className="mx-auto max-w-xl p-8"><ErrorState message={errorMessage(q.error, 'Could not load this attempt')} onRetry={() => void q.refetch()} /></div>;
  }
  if (q.data.report || q.data.submitted_at) {
    return (
      <div className="min-h-dvh bg-bg px-4 py-6">
        <div className="mx-auto mb-4 max-w-4xl">
          <Link to="/interview?tab=debug" className="inline-flex items-center gap-1 text-xs text-muted hover:text-text"><ArrowLeft className="size-3.5" /> Practice</Link>
        </div>
        <DebugReportView attempt={q.data} />
      </div>
    );
  }
  return <Workspace key={q.data.id} a={q.data} />;
}
