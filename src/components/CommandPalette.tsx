import {
  Fragment,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarCheck,
  CornerDownLeft,
  FileText,
  Globe,
  ListChecks,
  Search,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { api } from '../api/client';
import { useCompanies } from '../api/hooks';
import { NAV } from '../layout/nav';
import { useDialogFocus } from '../lib/useDialogFocus';
import { useScrollLock } from '../lib/useScrollLock';
import type { JobList } from '../api/types';

interface PaletteItem {
  id: string;
  label: string;
  hint?: string;
  group: 'Go to' | 'Actions' | 'Companies' | 'Jobs';
  icon: LucideIcon;
  run: () => void;
}


function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-faint">
      {children}
    </kbd>
  );
}

/**
 * ⌘K command palette: jump to pages, apply filter presets, trigger a run,
 * or deep-link into a job. Mounted only while open, so state resets each time.
 */
export function CommandPalette({ onClose }: { onClose: () => void }) {
  const navigate = useNavigate();
    const [query, setQuery] = useState('');
  const [sel, setSel] = useState(0);
  const panel = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Scored jobs for search — one fetch, filtered client-side.
  const jobs = useQuery({
    queryKey: ['jobs', 'palette'],
    queryFn: () => api<JobList>('/api/jobs?limit=200&sort=score'),
  });

  const companies = useCompanies();
  const list = useRef<HTMLDivElement>(null);

  useScrollLock();
  useDialogFocus(panel);
  useEffect(() => inputRef.current?.focus(), []);
  // The arrow keys move the highlight; keep it inside the scrolled list.
  useEffect(() => {
    list.current?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [sel]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const nav: PaletteItem[] = NAV.map((n) => ({
      id: `nav-${n.to}`,
      label: n.label,
      group: 'Go to',
      icon: n.icon,
      run: () => void navigate(n.to),
    }));
    // Pages that are not in the main menu but worth a jump.
    nav.push(
      { id: 'nav-review', label: 'Weekly review', group: 'Go to', icon: CalendarCheck, run: () => void navigate('/review') },
      { id: 'nav-resume', label: 'My resume', group: 'Go to', icon: FileText, run: () => void navigate('/profile/resume') },
    );
    const actions: PaletteItem[] = [
      {
        id: 'strong',
        label: 'Strong fits (80+)',
        hint: 'filter',
        group: 'Actions',
        icon: Zap,
        run: () => void navigate('/jobs?min_score=80'),
      },
      {
        id: 'sponsor',
        label: 'Sponsorship: yes',
        hint: 'filter',
        group: 'Actions',
        icon: BadgeCheck,
        run: () => void navigate('/jobs?sponsorship=yes'),
      },
      {
        id: 'remote',
        label: 'Remote only',
        hint: 'filter',
        group: 'Actions',
        icon: Globe,
        run: () => void navigate('/jobs?work_mode=remote'),
      },
      {
        id: 'applied',
        label: 'Applied jobs',
        hint: 'filter',
        group: 'Actions',
        icon: ListChecks,
        run: () => void navigate('/jobs?status=applied'),
      },
    ];
    const jobItems: PaletteItem[] = (jobs.data?.jobs ?? []).map((j) => ({
      id: `job-${j.id}`,
      label: j.title,
      hint: `${j.company}${j.fit_score != null ? ` · ${j.fit_score}` : ''}`,
      group: 'Jobs',
      icon: Briefcase,
      run: () => void navigate(`/jobs?job=${j.id}`),
    }));
    const companyItems: PaletteItem[] = (companies.data?.companies ?? []).map((c) => ({
      id: `company-${c.id}`,
      label: c.name,
      hint: c.jobs_open ? `${c.jobs_open} open` : undefined,
      group: 'Companies',
      icon: Building2,
      run: () => void navigate(`/companies/${c.id}`),
    }));
    if (!q) return [...nav, ...actions, ...jobItems.slice(0, 5)];
    return [...nav, ...actions, ...companyItems, ...jobItems]
      .filter((it) => it.label.toLowerCase().includes(q) || it.hint?.toLowerCase().includes(q))
      .slice(0, 12);
  }, [query, jobs.data, companies.data, navigate]);

  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSel((s) => Math.min(s + 1, items.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSel((s) => Math.max(s - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const it = items[sel];
      if (it) {
        onClose();
        it.run();
      }
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.preventDefault();
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-[60]">
      <div
        className="fade-enter absolute inset-0 bg-black/60"
        onClick={onClose}
        aria-hidden
      />
      <div
        className="anim-rise absolute left-1/2 top-24 w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-card border border-border bg-surface shadow-2xl"
        ref={panel}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
      >
        <div className="flex items-center gap-2.5 border-b border-border px-4">
          <Search className="size-4 shrink-0 text-faint" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSel(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Search jobs, companies, pages…"
            aria-label="Command palette input"
            className="h-12 w-full bg-transparent text-sm text-text outline-none placeholder:text-faint"
          />
          <Kbd>esc</Kbd>
        </div>
        <div ref={list} className="max-h-80 overflow-y-auto p-2">
          {items.length === 0 && (
            <p className="px-3 py-8 text-center text-xs text-faint">No matches</p>
          )}
          {items.map((it, i) => (
            <Fragment key={it.id}>
              {items[i - 1]?.group !== it.group && (
                <div className="px-2.5 pt-2 pb-1 font-mono text-[10px] tracking-wide text-faint uppercase">
                  {it.group}
                </div>
              )}
              <button
                onClick={() => {
                  onClose();
                  it.run();
                }}
                onMouseEnter={() => setSel(i)}
                data-active={i === sel}
                className={clsx(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-100',
                  i === sel ? 'bg-accent/10 text-accent' : 'text-text hover:bg-surface-2',
                )}
              >
                <it.icon
                  className={clsx('size-4 shrink-0', i === sel ? 'text-accent' : 'text-faint')}
                />
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {it.hint && (
                  <span className="shrink-0 font-mono text-[11px] text-faint">{it.hint}</span>
                )}
              </button>
            </Fragment>
          ))}
        </div>
        <div className="flex items-center gap-4 border-t border-border px-4 py-2 text-[10px] text-faint">
          <span className="flex items-center gap-1.5">
            <Kbd>↑</Kbd>
            <Kbd>↓</Kbd> navigate
          </span>
          <span className="flex items-center gap-1.5">
            <Kbd>
              <CornerDownLeft className="size-3" />
            </Kbd>{' '}
            open
          </span>
          <span className="ml-auto font-mono">{jobs.data?.jobs.length ?? 0} jobs indexed</span>
        </div>
      </div>
    </div>
  );
}
