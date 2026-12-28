import { useState } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowUpRight } from 'lucide-react';
import { CompanyLogo } from '../components/CompanyLogo';
import { payText, relTime } from '../lib/format';
import { classifyRole, SOURCE_LABEL, WORK_MODE_LABEL, useRecentJobs, type ApiRecentJob, type RoleCategory } from './recentJobs';

type Category = 'All' | RoleCategory;

interface RecentJob {
  id: string;
  company: string;
  logoUrl?: string;
  title: string;
  category: RoleCategory | null;
  location: string;
  workMode: string;
  salary: string;
  sponsorsH1b: boolean;
  source: string;
  postedAgo: string;
}

const CATEGORIES: Category[] = ['All', 'Engineering', 'AI & Data', 'Product & Design', 'Finance & Ops'];

function toRecentJob(j: ApiRecentJob): RecentJob {
  const pay = payText(
    { pay_min: j.pay_min, pay_max: j.pay_max, pay_currency: j.pay_currency, pay_period: j.pay_period },
    true,
  );
  return {
    id: String(j.id),
    company: j.company,
    logoUrl: j.logo_url,
    title: j.title,
    category: classifyRole(j.title),
    location: j.location || 'United States',
    workMode: WORK_MODE_LABEL[j.work_mode] ?? '',
    salary: pay ?? '',
    sponsorsH1b: j.sponsorship === 'yes' || j.h1b_filer,
    source: SOURCE_LABEL[j.source] ?? j.source,
    postedAgo: relTime(j.first_seen_at),
  };
}

/** Live, scrollable feed of roles indexed directly from employer career pages. */
export function JobsAddedToday({ openJobs, companies }: { openJobs: string; companies: string }) {
  const [category, setCategory] = useState<Category>('All');
  const live = useRecentJobs();
  const all = (live.data?.jobs ?? []).map(toRecentJob);
  const visible = category === 'All' ? all : all.filter((j) => j.category === category);

  return (
    <section id="jobs-today" className="scroll-mt-16 border-t border-border bg-surface/40">
      <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-20">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-xl">
            <p className="font-mono text-xs tracking-wider text-faint uppercase">Fresh from career pages</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-[-0.02em] sm:text-4xl">
              Jobs added today.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
              {openJobs} open roles tracked across {companies} company boards, refreshed daily with salary ranges and employer sponsorship records attached.
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter recent roles by category">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={category === cat}
                onClick={() => setCategory(cat)}
                className={clsx(
                  'rounded-md border px-3 py-1.5 text-xs font-medium transition-colors',
                  category === cat
                    ? 'border-text bg-text text-bg'
                    : 'border-border bg-surface text-muted hover:border-text/30 hover:text-text',
                )}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-7 overflow-hidden rounded-xl border border-border bg-surface">
          <div className="flex items-center justify-between border-b border-border bg-surface-2/60 px-4 py-2 font-mono text-[11px] text-faint sm:px-5">
            <span>
              {live.isLoading
                ? 'Loading roles'
                : `${visible.length} live ${visible.length === 1 ? 'role' : 'roles'}${category !== 'All' ? ` in ${category}` : ''}`}
            </span>
            <span>Scroll to browse</span>
          </div>
          <div className="max-h-[340px] divide-y divide-border overflow-y-auto overscroll-contain">
            {live.isLoading ? (
              Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5" aria-hidden="true">
                  <span className="skeleton size-9 shrink-0 rounded-lg" />
                  <span className="flex-1 space-y-2">
                    <span className="skeleton block h-3.5 w-2/5 rounded" />
                    <span className="skeleton block h-3 w-1/4 rounded" />
                  </span>
                </div>
              ))
            ) : visible.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-muted">
                {all.length === 0 ? 'The newest roles could not be loaded. Sign up to browse them all.' : `No recent roles in ${category} right now. Try All.`}
              </p>
            ) : (
              visible.map((job) => (
                <Link
                  key={job.id}
                  to="/signup"
                  className="group flex flex-col gap-3 px-4 py-3.5 transition-colors hover:bg-surface-2/50 sm:flex-row sm:items-center sm:justify-between sm:px-5"
                >
                  <div className="flex min-w-0 items-start gap-3.5 sm:items-center">
                    <CompanyLogo name={job.company} url={job.logoUrl} size="lg" className="size-9" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <span className="truncate text-sm font-semibold text-text transition-colors group-hover:text-accent">
                          {job.title}
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                        <span className="font-medium text-text/80">{job.company}</span>
                        <span aria-hidden="true" className="text-faint">·</span>
                        <span>{job.location}</span>
                        {job.workMode && (
                          <>
                            <span aria-hidden="true" className="text-faint">·</span>
                            <span>{job.workMode}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pl-12 sm:shrink-0 sm:pl-0">
                    {job.salary && <span className="font-mono text-xs font-medium text-text">{job.salary}</span>}
                    {job.sponsorsH1b && (
                      <span className="rounded-md bg-good/10 px-2 py-0.5 text-[11px] font-medium text-good">
                        H-1B sponsor
                      </span>
                    )}
                    {job.source && (
                      <span className="hidden rounded-md border border-border px-2 py-0.5 font-mono text-[11px] text-faint md:inline-block">
                        {job.source}
                      </span>
                    )}
                    <span className="font-mono text-[11px] text-faint">{job.postedAgo}</span>
                    <ArrowUpRight className="size-3.5 text-faint transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-text" />
                  </div>
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="mt-4 flex flex-col justify-between gap-2 text-xs text-faint sm:flex-row sm:items-center">
          <span>
            Live postings indexed directly from employer career boards. Sign up to see matches scored against your resume.
          </span>
          <Link to="/signup" className="shrink-0 font-medium text-text underline decoration-border underline-offset-4 hover:decoration-text">
            Browse all open roles
          </Link>
        </div>
      </div>
    </section>
  );
}
