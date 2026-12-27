import { useEffect, useState } from 'react';
import { Copy, Download, LoaderCircle, PenLine, RefreshCw } from 'lucide-react';
import { useMe } from '../api/auth';
import { downloadFile, errorMessage } from '../api/client';
import { ErrorState } from './States';
import { useCoverLetter, useWriteCoverLetter } from '../api/hooks';
import type { JobDetail } from '../api/types';
import { copyText } from '../lib/clipboard';
import { toast } from '../lib/toast';
import { useUnsavedGuard } from '../lib/useUnsavedGuard';

const today = () => new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });

/** The cover letter for a job: generate, read on a page, edit, copy, download as a PDF. */
export function CoverLetterPanel({
  job,
  onUnsaved,
}: {
  job: JobDetail;
  /** Told when an edit is waiting to be saved, and when it no longer is. */
  onUnsaved?: (unsaved: boolean) => void;
}) {
  const me = useMe();
  const letter = useCoverLetter(job.id, true);
  const write = useWriteCoverLetter(job.id);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const unsaved = editing && text !== (letter.data?.body ?? '');
  useUnsavedGuard(unsaved);
  useEffect(() => {
    onUnsaved?.(unsaved);
    return () => onUnsaved?.(false);
  }, [unsaved, onUnsaved]);
  // The PDF comes from the API (the same file the extension attaches), not
  // the browser's print dialog, which stamps the page address and title on
  // it and names the file after the tab.
  const [downloading, setDownloading] = useState(false);
  const download = () => {
    setDownloading(true);
    downloadFile(`/api/jobs/${job.id}/cover-letter/pdf?download=1`, 'Cover_Letter.pdf')
      .catch((e: unknown) => toast.error(errorMessage(e)))
      .finally(() => setDownloading(false));
  };

  const name = me.data?.name || me.data?.email || '';
  const generate = () => write.mutate(undefined, { onError: (e) => toast.error(errorMessage(e)) });
  // A new letter replaces the user's own edits for good.
  const rewrite = () => {
    if (!letter.data?.edited || window.confirm('Write a new letter? It replaces the one you edited.')) generate();
  };
  const writing = write.isPending && write.variables === undefined;

  if (letter.isLoading) return <div className="skeleton h-96 w-full" />;
  // A failed read is not "no letter": offering to write one would replace it.
  if (letter.isError && !letter.data) return <ErrorState message={errorMessage(letter.error)} onRetry={() => void letter.refetch()} />;
  if (!letter.data && !writing) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 rounded-card border border-dashed border-border px-6 py-16 text-center">
        <span className="rounded-full bg-accent/10 p-3 text-accent">
          <PenLine className="size-5" />
        </span>
        <h3 className="text-base font-semibold text-text">A cover letter for {job.company}</h3>
        <p className="max-w-sm text-xs leading-relaxed text-muted">
          Written from your profile and resume for this role. It connects your experience to what the team needs
          without repeating your resume, and you can edit every word.
        </p>
        <button onClick={generate} className="mt-1 inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg hover:bg-accent/85">
          <PenLine className="size-4" /> Write my letter
        </button>
        <span className="text-[11px] text-faint">Takes about five seconds.</span>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-1.5">
        {editing ? (
          <>
            <button
              onClick={() =>
                write.mutate(text, {
                  onSuccess: () => {
                    setEditing(false);
                    toast.success('Letter saved.');
                  },
                  onError: (e) => toast.error(errorMessage(e)),
                })
              }
              disabled={write.isPending}
              className="rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-bg hover:bg-accent/85 disabled:opacity-60"
            >
              {write.isPending ? 'Saving…' : 'Save'}
            </button>
            <button onClick={() => (!unsaved || window.confirm('Discard your changes to the letter?')) && setEditing(false)} className="rounded-lg px-3 py-1.5 text-xs text-muted hover:text-text">
              Cancel
            </button>
          </>
        ) : (
          <>
            <ToolButton
              icon={PenLine}
              label="Edit"
              onClick={() => {
                setText(letter.data?.body ?? '');
                setEditing(true);
              }}
              disabled={writing}
            />
            <ToolButton
              icon={Copy}
              label="Copy"
              onClick={() => void copyText(letter.data?.body ?? '').then((ok) => (ok ? toast.success('Copied.') : toast.error("Couldn't copy.")))}
              disabled={writing}
            />
            <ToolButton
              icon={downloading ? LoaderCircle : Download}
              label="Download PDF"
              onClick={download}
              disabled={writing || downloading}
              spin={downloading}
            />
            <ToolButton icon={writing ? LoaderCircle : RefreshCw} label={writing ? 'Writing…' : 'Rewrite'} onClick={rewrite} disabled={writing} spin={writing} />
          </>
        )}
        {letter.data?.edited && !editing && <span className="ml-auto text-[11px] text-faint">Edited by you</span>}
      </div>

      <article className="rounded-card border border-border bg-surface px-7 py-8 shadow-sm sm:px-10">
        <header className="mb-6">
          <div className="text-lg font-semibold text-text">{name}</div>
          <div className="text-xs text-muted">{me.data?.email}</div>
          <div className="mt-3 text-xs text-muted">{today()}</div>
          <div className="mt-3 text-xs text-muted">
            Hiring Team, {job.company}
            <br />
            Re: {job.title}
          </div>
        </header>
        {writing ? (
          <div className="space-y-2.5">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className={`skeleton h-3 ${i % 4 === 3 ? 'w-2/3' : 'w-full'}`} />
            ))}
          </div>
        ) : editing ? (
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={20}
            aria-label="Cover letter"
            className="w-full resize-y rounded-lg border border-border bg-surface-2/50 p-3 text-[14px] leading-relaxed text-text focus:border-accent/60"
          />
        ) : (
          <div className="space-y-3.5 text-[14px] leading-[1.65] text-text">
            {(letter.data?.body ?? '').split(/\n{2,}/).map((p, i) => (
              <p key={i} className="whitespace-pre-line">
                {p}
              </p>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}

function ToolButton({ icon: Icon, label, onClick, disabled, spin }: {
  icon: typeof Copy; label: string; onClick: () => void; disabled?: boolean; spin?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-text transition-colors hover:border-accent/40 disabled:opacity-60"
    >
      <Icon className={`size-3.5 ${spin ? 'animate-spin' : ''}`} /> {label}
    </button>
  );
}
