import { Suspense, useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { prefetchRoute, useWarmup } from '../lib/warmup';
import { ErrorBoundary } from '../components/ErrorBoundary';
import clsx from 'clsx';
import { LogOut, MoreHorizontal, Search, X } from 'lucide-react';
import { useScrollRestoration } from './useScrollRestoration';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useLogout, useMe } from '../api/auth';
import { ConnectionBanner } from './ConnectionBanner';
import { NAV } from './nav';
import { ThemeToggle } from '../lib/theme';
import { NotificationBell } from '../components/NotificationBell';
import { SidebarSearches } from '../components/SavedSearches';
import { Logo } from '../components/Logo';
import { Avatar } from '../components/Avatar';
import { CommandPalette } from '../components/CommandPalette';
import { ApplyCheck } from '../components/ApplyCheck';
import {
  fetchToday,
  useHealth,
  useLatestRun,
  useStats,
} from '../api/hooks';
import { relTime } from '../lib/format';
import type { JobList } from '../api/types';
import { toast } from '../lib/toast';
import { isTopDialog, useDialogFocus } from '../lib/useDialogFocus';
import { SkeletonRows } from '../components/States';

function UserMenu() {
  const me = useMe();
  const logout = useLogout();
  const user = me.data;
  if (!user) return null;
  return (
    <div className="flex items-center gap-2 border-t border-border px-3 py-3">
      <Avatar user={user} />
      <NavLink to="/profile" className="min-w-0 flex-1 hover:opacity-80" title="Your profile">
        <div className="truncate text-xs font-medium text-text">{user.name || user.email}</div>
        {user.name && <div className="truncate text-[11px] text-faint">{user.email}</div>}
      </NavLink>
      <button
        onClick={() => logout.mutate()}
        aria-label="Log out"
        title="Log out"
        className="rounded-lg p-1.5 text-muted transition-colors duration-150 hover:bg-surface-2 hover:text-text"
      >
        <LogOut className="size-4" />
      </button>
    </div>
  );
}


function HealthDot({ pulse = false }: { pulse?: boolean }) {
  const health = useHealth();
  return (
    <span
      className={clsx(
        'inline-block size-2 rounded-full',
        pulse && 'animate-pulse',
        health.data ? 'bg-good' : health.isError ? 'bg-bad' : 'bg-warn',
      )}
      title={
        pulse
          ? 'Run in flight'
          : health.data
            ? 'API healthy'
            : health.isError
              ? 'API unreachable'
              : 'checking…'
      }
      role="img"
      aria-label={health.data ? 'API healthy' : 'API unreachable'}
    />
  );
}

function TopBarMeta() {
  const latest = useLatestRun();
  const run = latest.data?.runs[0];
  return (
    <span className="hidden items-center gap-2 text-xs text-muted sm:flex">
      {run && (
        <span title={run.started_at}>
          Last run {relTime(run.started_at)}
        </span>
      )}
    </span>
  );
}

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/**
 * Matches that came in over the last day and wait for a decision, read from
 * Today's own cached list: it never fetches (enabled: false), so the badge
 * shows once Today has loaded and costs no request. It names Today's fetch
 * all the same: an observer without one leaves the shared query without it.
 */
function useTodayToReview(): number {
  const { data } = useQuery<JobList>({ queryKey: ['today'], queryFn: () => fetchToday(), enabled: false });
  const [now] = useState(() => Date.now());
  return (data?.jobs ?? []).filter((j) => !j.application_status && now - new Date(j.first_seen_at).getTime() < 86_400_000).length;
}

/** A sidebar count: small, tabular, and read out with what it counts. */
function NavCount({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return (
    <span className="rounded-full bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent tabular-nums">
      <span aria-hidden>{n}</span>
      <span className="sr-only">{`${n} ${label}`}</span>
    </span>
  );
}

/** The phone's other pages, in a sheet over the tab bar. */
function MoreSheet({ onClose }: { onClose: () => void }) {
  const panel = useRef<HTMLDivElement>(null);
  useDialogFocus(panel);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented && isTopDialog(panel.current)) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
      <div className="fixed inset-0 z-50 flex items-end bg-black/40 lg:hidden" onClick={onClose}>
        <div
          ref={panel}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-label="More pages"
          onClick={(e) => e.stopPropagation()}
          className="w-full rounded-t-2xl outline-none border-t border-border bg-surface p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] shadow-2xl"
        >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-xs font-semibold text-text">More sections</span>
            <button type="button" onClick={onClose} aria-label="Close menu" className="rounded-lg p-1 text-muted hover:text-text">
              <X className="size-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {NAV.filter((n) => !n.mobile).map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                onClick={() => onClose()}
                className={({ isActive }) =>
                  clsx(
                    'flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm font-medium transition-colors',
                    isActive ? 'border-accent/40 bg-accent/10 text-accent' : 'border-border bg-surface-2/50 text-text hover:border-accent/30',
                  )
                }
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{label}</span>
              </NavLink>
            ))}
          </div>
        </div>
      </div>
  );
}

export function AppShell() {
  useScrollRestoration();
  useWarmup();
  const qc = useQueryClient();
  const latest = useLatestRun();
  const stats = useStats();
  const location = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const interviewingCount = stats.data?.by_status?.interviewing ?? 0;
  const toReview = useTodayToReview();
  const latestRun = latest.data?.runs[0];
  const running = latestRun != null && latestRun.status === 'running';

  // ⌘K / Ctrl+K toggles the command palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // When a run we saw in flight finishes, refresh everything once.
  const seenRunning = useRef<number | null>(null);
  useEffect(() => {
    const run = latest.data?.runs[0];
    if (!run) return;
    if (run.status === 'running') {
      seenRunning.current = run.id;
      return;
    }
    if (seenRunning.current === run.id) {
      seenRunning.current = null;
      toast.success('New jobs are in. Refreshing your list.');
      void qc.invalidateQueries();
    }
  }, [latest.data, qc]);

  return (
    <div className="flex min-h-svh">
      {/* Sidebar (desktop) */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-56 flex-col border-r border-border bg-surface lg:flex">
        <div className="flex h-14 items-center border-b border-border px-5">
          <Logo />
        </div>
        <nav className="flex-1 space-y-0.5 p-3">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              onMouseEnter={() => prefetchRoute(qc, to)}
              onFocus={() => prefetchRoute(qc, to)}
              className={({ isActive }) =>
                clsx(
                  'relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors duration-150',
                  isActive ? 'bg-accent/10 text-accent' : 'text-muted hover:bg-surface-2 hover:text-text',
                )
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-accent" />
                  )}
                  <Icon className="size-4" />
                  <span className="flex-1 truncate">{label}</span>
                  {to === '/' && <NavCount n={toReview} label="new to review" />}
                  {to === '/tracker' && <NavCount n={interviewingCount} label="interviewing" />}
                </>
              )}
            </NavLink>
          ))}
          <SidebarSearches />
        </nav>
        <UserMenu />
      </aside>

      {/* Main column */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-56">
        {/* Top bar */}
        <header className="sticky top-0 z-40 border-b border-border bg-bg/80 backdrop-blur">
          <ConnectionBanner />
          <div className="flex h-14 items-center gap-3 px-4 md:px-6">
            <span className="lg:hidden">
              <Logo />
            </span>
            <button
              onClick={() => setPaletteOpen(true)}
              aria-keyshortcuts="Meta+K Control+K"
              className="group flex h-9 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-border bg-surface px-3 text-sm text-faint shadow-[0_1px_2px_rgb(0_0_0/0.04)] transition-[border-color,box-shadow,color] duration-150 hover:border-accent/40 hover:text-muted hover:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-accent)_12%,transparent)] sm:max-w-72 lg:max-w-[26rem]"
            >
              <Search className="size-4 shrink-0 text-muted transition-colors group-hover:text-accent" />
              <span className="truncate sm:hidden">Search</span>
              <span className="hidden truncate sm:inline">Search jobs, companies, pages…</span>
              <kbd aria-hidden="true" className="ml-auto hidden items-center gap-0.5 rounded-md border border-border bg-surface-2 px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted sm:inline-flex">
                {isMac ? '⌘' : 'Ctrl'}<span className="text-faint">K</span>
              </kbd>
            </button>
            <div className="ml-auto flex shrink-0 items-center gap-3">
              <TopBarMeta />
              <HealthDot pulse={running} />
              <NotificationBell />
              <ThemeToggle />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-5 pb-24 md:px-6 md:pt-6 lg:pb-6">
          <div key={location.pathname} className="route-enter">
            <ErrorBoundary resetKey={location.pathname}>
              <Suspense fallback={<SkeletonRows rows={6} />}>
                <Outlet />
              </Suspense>
            </ErrorBoundary>
          </div>
        </main>
      </div>

      {/* Bottom tab bar (phones and tablets) */}
      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-bg/90 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      >
        {NAV
          .filter((n) => n.mobile)
          .map(({ to, label, icon: Icon }) => (
            <NavLink
              key={to}
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                clsx(
                  'flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors duration-150',
                  isActive ? 'text-accent' : 'text-faint hover:text-text',
                )
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          aria-label="More pages"
          className={clsx(
            'flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium transition-colors duration-150',
            moreOpen ? 'text-accent' : 'text-faint hover:text-text',
          )}
        >
          <MoreHorizontal className="size-5" />
          More
        </button>
      </nav>

      {moreOpen && <MoreSheet onClose={() => setMoreOpen(false)} />}

      {paletteOpen && <CommandPalette onClose={() => setPaletteOpen(false)} />}
      <ApplyCheck />
    </div>
  );
}
