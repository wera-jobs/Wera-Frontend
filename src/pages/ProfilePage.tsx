import { useEffect, useRef, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowRight, Camera, CheckCircle2, Circle, Download, FileText, LoaderCircle, Save, UserRound } from 'lucide-react';
import { useAvatar, useMe } from '../api/auth';
import { errorMessage, errorOrNull } from '../api/client';
import { useApplicant } from '../api/extension';
import { useDraftProfile, useMyUsage, useProfile, useSaveProfile } from '../api/profile';
import type { Answers, Preferences } from '../api/types';
import { Avatar } from '../components/Avatar';
import { ErrorState, Skeleton } from '../components/States';
import { money, relTime } from '../lib/format';
import { useActiveSection } from '../lib/useActiveSection';
import { toast } from '../lib/toast';
import { useDocumentTitle } from '../lib/useDocumentTitle';
import { useUnsavedGuard } from '../lib/useUnsavedGuard';
import { MAX_PROFILE_CHARS, ProfileEditor } from '../profile/ProfileEditor';
import { DEFAULT_PREFS, PreferencesFields, prefsProblem } from '../profile/PreferencesFields';
import { ResumeUpload } from '../profile/ResumeUpload';
import { ApplicationDetails } from '../profile/ApplicationDetails';
import { SavedAnswers } from '../profile/SavedAnswers';
import { ResumeSection } from '../profile/ResumeSection';

function Card({ title, hint, badge, children }: { title: string; hint?: string; badge?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-card border border-border bg-surface p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-text">{title}</h2>
        {badge && <span className="rounded-full border border-border bg-surface-2 px-2 py-0.5 text-[10px] font-medium text-faint">{badge}</span>}
      </div>
      {hint && <p className="mt-0.5 mb-4 text-xs text-muted">{hint}</p>}
      {!hint && <div className="mb-4" />}
      {children}
    </section>
  );
}

function ProfileReadiness({
  resumeChars,
  prefs,
  markdown,
}: {
  resumeChars: number;
  prefs: Preferences;
  markdown: string;
}) {
  const applicant = useApplicant();
  const a = applicant.data?.applicant;
  const items = [
    { label: 'Resume uploaded', done: resumeChars > 0, href: '/profile/resume', isRoute: true },
    { label: 'Target roles & level set', done: prefs.role_families.length > 0 && prefs.levels.length > 0, href: '#want', isRoute: false },
    { label: 'Profile text saved', done: markdown.trim().length > 0, href: '#text', isRoute: false },
    { label: 'Autofill contact details', done: Boolean(a?.first_name && a?.email), href: '#application', isRoute: false },
  ];
  const doneCount = items.filter((i) => i.done).length;
  const pct = Math.round((doneCount / items.length) * 100);

  return (
    <Card title="Profile readiness" hint={doneCount === items.length ? 'Ready for matching and extension autofill.' : 'Complete these for better matches and faster autofill.'}>
      <div className="mb-3 flex items-center justify-between text-xs">
        <span className="font-mono font-semibold text-text">{doneCount}/{items.length}</span>
        <span className="text-faint">{pct}%</span>
      </div>
      <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className={clsx('h-full transition-all duration-300', doneCount === items.length ? 'bg-good' : 'bg-accent')} style={{ width: `${pct}%` }} />
      </div>
      <ul className="space-y-2 text-xs">
        {items.map((item) => (
          <li key={item.label} className="flex items-center gap-2">
            {item.done
              ? <CheckCircle2 className="size-3.5 shrink-0 text-good" />
              : <Circle className="size-3.5 shrink-0 text-faint" />}
            {item.done ? (
              <span className="text-muted">{item.label}</span>
            ) : item.isRoute ? (
              <Link to={item.href} className="font-medium text-text hover:text-accent hover:underline">{item.label}</Link>
            ) : (
              <a
                href={item.href}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(item.href.slice(1))?.scrollIntoView({ block: 'start', behavior: 'smooth' });
                }}
                className="font-medium text-text hover:text-accent hover:underline"
              >
                {item.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function UsageCard() {
  const usage = useMyUsage();
  const u = usage.data;
  const pct = u && u.monthly_budget_usd > 0 ? Math.min(100, (u.month_spend_usd / u.monthly_budget_usd) * 100) : 0;
  return (
    <Card title="AI usage this month" hint="Scoring and profile drafts run on a shared AI budget.">
      {!u && usage.isError ? (
        <ErrorState message={errorMessage(usage.error)} onRetry={() => void usage.refetch()} />
      ) : !u ? (
        <Skeleton className="h-10 w-full" />
      ) : (
        <div className="space-y-2">
          <div className="flex items-baseline justify-between text-xs">
            <span className="font-mono text-lg text-text">{money(u.month_spend_usd)}</span>
            <span className="text-muted">of {money(u.monthly_budget_usd)}</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              className={pct > 90 ? 'h-full bg-bad' : 'h-full bg-accent'}
              style={{ width: `${pct}%` }}
            />
          </div>
          {u.remaining_usd <= 0 && (
            <p className="text-xs text-warn">
              Budget used up: new jobs wait unscored until next month.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}

function ProfileHeader() {
  const me = useMe();
  const avatar = useAvatar();
  const input = useRef<HTMLInputElement>(null);
  const user = me.data;
  if (!user) return null;
  return (
    <section className="flex flex-wrap items-center gap-5 rounded-card border border-border bg-surface p-5">
      <div className="group relative">
        <Avatar user={user} size={72} />
        <button
          type="button"
          onClick={() => input.current?.click()}
          aria-label="Change profile picture"
          className="absolute inset-0 flex items-center justify-center rounded-full bg-black/45 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 focus-visible:opacity-100"
        >
          {avatar.isPending ? <LoaderCircle className="size-5 animate-spin" /> : <Camera className="size-5" />}
        </button>
        <input
          ref={input}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) avatar.mutate(f, { onError: (err) => toast.error(errorOrNull(err) ?? 'Upload failed') });
            e.target.value = '';
          }}
        />
      </div>
      <div className="min-w-0 flex-1">
        <h1 className="text-[26px] leading-tight font-semibold">{user.name || 'Your profile'}</h1>
        <p className="mt-0.5 text-sm text-muted">{user.email}</p>
        <p className="mt-1 text-xs text-faint">Member since {new Date(user.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
      </div>
      <div className="flex gap-2">
        <button onClick={() => input.current?.click()} className="rounded-lg border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium text-text hover:border-accent/40">
          {user.avatar_version ? 'Change photo' : 'Add photo'}
        </button>
        {user.avatar_version && (
          <button onClick={() => avatar.mutate(null, { onError: (e: unknown) => toast.error(errorMessage(e)) })} className="rounded-lg px-3 py-1.5 text-xs text-muted hover:text-bad">
            Remove
          </button>
        )}
      </div>
    </section>
  );
}

function ResumeCard({ resumeChars, onUploaded }: { resumeChars: number; onUploaded: (n: number) => void }) {
  const profile = useProfile();
  const [showText, setShowText] = useState(false);
  const file = profile.data?.resume_file;
  return (
    <Card title="Resume" hint="Upload a new version, then redraft the profile text.">
      {file && (
        <div className="mb-3 flex items-center gap-2 rounded-lg border border-border bg-surface-2/60 px-3 py-2">
          <FileText className="size-4 shrink-0 text-accent" />
          <div className="min-w-0 flex-1">
            <div className="truncate text-xs font-medium text-text">{file.filename}</div>
            <div className="text-[11px] text-faint">Uploaded {relTime(file.uploaded_at)}</div>
          </div>
          <a href="/api/profile/resume/file" target="_blank" rel="noreferrer" className="rounded-md px-2 py-1 text-xs font-medium text-accent hover:bg-accent/10">
            View
          </a>
          <a href="/api/profile/resume/file?download=1" className="rounded-md p-1 text-muted hover:text-text" aria-label="Download resume">
            <Download className="size-3.5" />
          </a>
        </div>
      )}
      <ResumeUpload resumeChars={resumeChars} onUploaded={onUploaded} />
      <Link to="/profile/resume" className="mt-3 flex items-center gap-2 rounded-lg border border-accent/25 bg-accent/[0.06] px-3 py-2 text-xs font-medium text-accent hover:bg-accent/10">
        <FileText className="size-3.5" /> Edit, fit to one page and tailor it
        <ArrowRight className="ml-auto size-3.5" />
      </Link>
      {profile.data?.resume_text && (
        <div className="mt-3">
          <button onClick={() => setShowText((v) => !v)} className="text-xs font-medium text-muted hover:text-text">
            {showText ? 'Hide' : 'Show'} the text Wera read
          </button>
          {showText && (
            <pre className="mt-2 max-h-72 overflow-auto rounded-lg border border-border bg-surface-2/50 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-muted">
              {profile.data.resume_text}
            </pre>
          )}
        </div>
      )}
    </Card>
  );
}

const SECTIONS = [
  ['want', 'What you want'],
  ['text', 'Profile text'],
  ['application', 'Application details'],
  ['answers', 'Saved answers'],
] as const;

/** The page is long: a line of links to its sections, and what the first two do. */
const SECTION_IDS = SECTIONS.map(([id]) => id);

function SectionLinks() {
  const active = useActiveSection(SECTION_IDS);
  return (
    <>
      {/* A child of the page itself, so it stays under the app header the whole way down, with the section in view lit. */}
      <nav aria-label="On this page" className="sticky top-14 z-20 -mx-1 -mt-2 flex flex-wrap gap-1 bg-bg/90 px-1 py-1.5 text-xs backdrop-blur">
        {SECTIONS.map(([id, label]) => (
          <a key={id} href={`#${id}`} aria-current={active === id ? 'location' : undefined}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
              window.history.replaceState(window.history.state, '', `#${id}`);
            }}
            className={clsx(
              'rounded-full border px-2.5 py-1 font-medium transition-colors',
              active === id ? 'border-accent/50 bg-accent/10 text-accent' : 'border-border bg-surface text-muted hover:border-accent/40 hover:text-text',
            )}>
            {label}
          </a>
        ))}
      </nav>
      <p className="-mt-3 text-xs text-muted">What you want and the profile text decide your matches. Saving them rematches your jobs.</p>
    </>
  );
}

function ProfileTabs() {
  const tab = ({ isActive }: { isActive: boolean }) =>
    clsx(
      '-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-medium transition-colors duration-150',
      isActive ? 'border-accent text-accent' : 'border-transparent text-muted hover:text-text',
    );
  return (
    <nav aria-label="Profile sections" className="flex gap-1 border-b border-border">
      <NavLink to="/profile" end className={tab}>
        <UserRound className="size-4" /> Profile
      </NavLink>
      <NavLink to="/profile/resume" className={tab}>
        <FileText className="size-4" /> Resume
      </NavLink>
    </nav>
  );
}

export default function ProfilePage({ tab = 'profile' }: { tab?: 'profile' | 'resume' }) {
  useDocumentTitle(tab === 'resume' ? 'Resume' : 'Profile');
  if (tab === 'resume') {
    return (
      <div className="space-y-5 pb-10">
        <ProfileHeader />
        <ProfileTabs />
        <ResumeSection />
      </div>
    );
  }
  return <ProfileOverview />;
}

function ProfileOverview() {
  const profile = useProfile();
  const draft = useDraftProfile();
  const save = useSaveProfile();

  const [prefs, setPrefs] = useState<Preferences>(DEFAULT_PREFS);
  const [answers, setAnswers] = useState<Answers>({});
  const [markdown, setMarkdown] = useState('');
  // The text as it is now, for a draft that comes back later.
  const text = useRef('');
  useEffect(() => {
    text.current = markdown;
  }, [markdown]);
  const [resumeChars, setResumeChars] = useState(0);
  const [dirty, setDirty] = useState(false);
  // Counts edits, so what was typed while a save was on its way stays unsaved.
  const edits = useRef(0);

  const load = (p: NonNullable<typeof profile.data>) => {
    setPrefs(p.preferences);
    setAnswers(p.answers ?? {});
    setMarkdown(p.markdown);
    setResumeChars(p.resume_chars);
  };
  // Load the saved profile into the form (again after each save).
  const [loadedFrom, setLoadedFrom] = useState<typeof profile.data>(undefined);
  if (profile.data && profile.data !== loadedFrom && !dirty) {
    setLoadedFrom(profile.data);
    load(profile.data);
  }
  // Leaving with edits not saved asks first.
  useUnsavedGuard(dirty);
  // A link to a section of this page (/profile#text): the page loads after the browser
  // looked for the anchor, so go there once the form is up. The two sections lower down
  // go to theirs when their own data has arrived (they grow as it does).
  const loaded = !!profile.data;
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (loaded && (id === 'want' || id === 'text')) document.getElementById(id)?.scrollIntoView({ block: 'start' });
  }, [loaded]);

  const edit =
    <T,>(set: (v: T) => void) =>
    (v: T) => {
      set(v);
      edits.current += 1;
      setDirty(true);
    };

  if (profile.isLoading) return <Skeleton className="h-96 w-full" />;
  if (profile.isLoadingError) return <ErrorState message={errorMessage(profile.error)} onRetry={() => void profile.refetch()} />;

  const problem = prefsProblem(prefs)
    ?? (markdown.trim() === '' ? 'The profile text is empty.' : null)
    ?? (markdown.length > MAX_PROFILE_CHARS ? `The profile text is ${(markdown.length - MAX_PROFILE_CHARS).toLocaleString()} characters over the limit. Shorten it to save.` : null);
  const onSave = () => {
    const saving = edits.current;
    save.mutate(
      { markdown, preferences: prefs, answers },
      {
        onSuccess: () => {
          if (edits.current === saving) setDirty(false);
          toast.success('Saved. Rematching your jobs in the background.');
        },
      },
    );
  };
  // A draft replaces the text, so it asks first when there is some, and
  // again when the text was edited while the draft was written.
  const onDraft = () => {
    if (markdown.trim() && !window.confirm('Replace your profile text with a new draft from your resume?')) return;
    draft.mutate(
      { preferences: prefs, answers },
      {
        onSuccess: (r) => {
          if (text.current !== markdown && !window.confirm('The draft is ready. Replace the text you edited meanwhile?')) return;
          edit(setMarkdown)(r.markdown);
        },
      },
    );
  };

  return (
    <div className="space-y-5 pb-20">
      <ProfileHeader />
      <ProfileTabs />
      <SectionLinks />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <div className="space-y-5">
          <div id="want" className="scroll-mt-20">
            <Card title="What you want" badge="Saves with Profile text">
              <PreferencesFields
                prefs={prefs}
                answers={answers}
                onPrefs={edit(setPrefs)}
                onAnswers={edit(setAnswers)}
              />
            </Card>
          </div>
          <div id="text" className="scroll-mt-20">
            <Card title="Profile text" badge="Saves with What you want">
              <ProfileEditor
                value={markdown}
                onChange={edit(setMarkdown)}
                onDraft={onDraft}
                drafting={draft.isPending}
                draftError={errorOrNull(draft.error)}
              />
            </Card>
          </div>
          <div id="application" className="scroll-mt-20">
            <Card title="Application details" badge="Saves separately" hint="Filled into job applications by the Chrome extension.">
              <ApplicationDetails />
            </Card>
          </div>
          <div id="answers" className="scroll-mt-20">
            <Card title="Saved answers" badge="Auto-saved" hint="What you answered on application forms. The Chrome extension gives the same answer when another form asks the same question.">
              <SavedAnswers />
            </Card>
          </div>
        </div>
        <div className="space-y-5 lg:sticky lg:top-20 lg:self-start">
          <ProfileReadiness resumeChars={resumeChars} prefs={prefs} markdown={markdown} />
          <ResumeCard resumeChars={resumeChars} onUploaded={setResumeChars} />
          <UsageCard />
        </div>
      </div>

      {dirty && (
        <div className="fixed inset-x-0 bottom-[calc(3.6rem+env(safe-area-inset-bottom))] z-40 border-t border-border bg-bg/90 backdrop-blur lg:bottom-0 lg:pl-56">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-end gap-x-3 gap-y-1 px-4 py-3 md:px-6">
            <span className={clsx('mr-auto min-w-0 text-xs', problem || save.error ? 'text-warn' : 'text-muted')} role="status">
              {problem ?? errorOrNull(save.error) ?? 'You have unsaved changes.'}
            </span>
            <button
              type="button"
              onClick={() => {
                // Back to what is saved, at once. A refetch that brings the same data
                // changes nothing, so the form is put back from what is already here.
                if (profile.data) load(profile.data);
                setDirty(false);
                save.reset();
                void profile.refetch();
              }}
              className="rounded-lg px-3 py-2 text-xs text-muted hover:text-text"
            >
              Discard
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={problem != null || save.isPending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-bg hover:bg-accent/85 disabled:opacity-50"
            >
              {save.isPending ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
              Save changes
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
