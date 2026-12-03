import { LoaderCircle, PenLine } from 'lucide-react';
import clsx from 'clsx';
import { INPUT_CLS } from '../lib/styles';

/** The most profile text the server saves (it is sent with every scoring call). */
export const MAX_PROFILE_CHARS = 12000;

/** The profile text the AI scores jobs against, with an AI draft button. */
export function ProfileEditor({
  value,
  onChange,
  onDraft,
  drafting,
  draftError,
}: {
  value: string;
  onChange: (v: string) => void;
  onDraft: () => void;
  drafting: boolean;
  draftError: string | null;
}) {
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted">
          Every job is scored against this text. Check it and fix anything that is wrong.
        </p>
        <button
          type="button"
          onClick={onDraft}
          disabled={drafting}
          className="inline-flex items-center gap-1.5 rounded-lg border border-accent-2/40 bg-accent-2/10 px-3 py-1.5 text-xs font-medium text-accent-2 transition-colors duration-150 hover:bg-accent-2/20 disabled:opacity-60"
        >
          {drafting ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <PenLine className="size-3.5" />
          )}
          {drafting ? 'Writing…' : value ? 'Redraft from my resume' : 'Draft from my resume'}
        </button>
      </div>
      {draftError && (
        <p role="alert" className="rounded-lg bg-bad/10 px-3 py-2 text-xs text-bad">
          {draftError}
        </p>
      )}
      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        rows={22}
        spellCheck
        aria-label="Profile text"
        placeholder={'# Candidate Profile\n\n## Target roles\n…'}
        className={clsx(INPUT_CLS, 'font-mono text-xs leading-relaxed', drafting && 'opacity-50')}
      />
      <div className={clsx('text-right text-[11px]', value.length > MAX_PROFILE_CHARS ? 'font-medium text-bad' : 'text-faint')} role={value.length > MAX_PROFILE_CHARS ? 'alert' : undefined}>
        {value.length.toLocaleString()} / {MAX_PROFILE_CHARS.toLocaleString()}{value.length > MAX_PROFILE_CHARS && ' · too long to save'}
      </div>
    </div>
  );
}
