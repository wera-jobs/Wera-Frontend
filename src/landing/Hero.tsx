import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import clsx from 'clsx';
import { ArrowRight } from 'lucide-react';
import { CompanyLogo } from '../components/CompanyLogo';
import { compact, payText, relTime } from '../lib/format';
import { SOURCE_LABEL, WORK_MODE_LABEL, useRecentJobs, type ApiRecentJob } from './recentJobs';

/**
 * The hero: today's real postings drift past on the right, the noise in
 * "Skip the noise"; every few seconds one stops and opens as a card.
 */
export interface HeroStats {
  companies: number;
  industries: number;
  open_jobs: number;
  h1b_filings: number;
  h1b_employers: number;
}

export const CTA = 'inline-flex items-center justify-center gap-2 rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-bg transition-colors hover:bg-accent/90';
export const GHOST = 'inline-flex items-center justify-center gap-2 rounded-lg border border-border bg-surface px-5 py-2.5 text-sm font-medium text-text transition-colors hover:border-text/30';

/** A real posting from the feed, as the hero shows it. */
interface Posting {
  title: string;
  company: string;
  logoUrl?: string;
  place: string;
  pay: string;
  age: string;
  source: string;
  sponsors: boolean;
}

function toPosting(j: ApiRecentJob): Posting {
  const mode = WORK_MODE_LABEL[j.work_mode];
  const raw = j.location?.trim() ?? '';
  // Some boards put "Company - Team" where the place belongs.
  const location = raw.toLowerCase().includes(j.company.toLowerCase()) ? '' : raw;
  const place = !location ? mode ?? 'United States' : mode && !location.toLowerCase().includes(mode.toLowerCase()) ? `${location} · ${mode}` : location;
  return {
    title: j.title.trim(),
    company: j.company,
    logoUrl: j.logo_url,
    place,
    pay: payText(j, true),
    age: relTime(j.first_seen_at),
    source: SOURCE_LABEL[j.source] ?? '',
    sponsors: j.sponsorship === 'yes' || j.h1b_filer,
  };
}

/**
 * Drawn while the feed loads or if the server is away: kinds of roles, never
 * a company name, so nothing on the page claims an employer posted something.
 */
const SAMPLE_TITLES = [
  'Registered Nurse, ICU', 'New Grad Software Engineer', 'Data Analyst', 'Mechanical Engineer II', 'Teacher, Grade 4',
  'Product Designer', 'Security Officer', 'Account Executive', 'Machine Learning Engineer', 'Pharmacy Technician',
  'Financial Analyst', 'Site Reliability Engineer', 'Warehouse Associate', 'Research Scientist', 'UX Researcher', 'Paralegal',
];
const SAMPLE: Posting[] = SAMPLE_TITLES.map((title) => ({ title, company: '', place: '', pay: '', age: '', source: '', sponsors: false }));

/**
 * "2h ago" while the newest posting is under three hours old, else null. Boards
 * are read in batches through the day, and an older age would read as stale.
 */
function freshAge(ms: number): string | null {
  return ms && Date.now() - ms < 3 * 3_600_000 ? relTime(new Date(ms).toISOString()) : null;
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <div>
      <div className="font-mono text-xl font-semibold tracking-tight text-text sm:text-2xl">{value}</div>
      <div className="mt-0.5 text-xs text-faint">{label}</div>
    </div>
  );
}

function PostingCard({ posting, className, style }: { posting: Posting; className?: string; style?: CSSProperties }) {
  return (
    <div className={clsx('w-[19rem] rounded-xl border border-border bg-surface p-3.5 text-left shadow-card', className)} style={style}>
      <div className="flex items-start gap-3">
        <CompanyLogo name={posting.company} url={posting.logoUrl} size="lg" className="size-9" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-text">{posting.title}</p>
          <p className="truncate text-xs text-muted">{posting.company} · {posting.place}</p>
        </div>
      </div>
      {posting.sponsors && (
        <p className="mt-2.5 inline-flex rounded-md bg-good/10 px-2 py-0.5 text-[11px] font-medium text-good">H-1B sponsor</p>
      )}
      <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
        <span className={clsx('font-mono', posting.pay ? 'text-text' : 'text-faint')}>{posting.pay || 'Pay not posted'}</span>
        <span className="truncate text-faint">{posting.age}{posting.source ? ` · ${posting.source}` : ''}</span>
      </div>
    </div>
  );
}

/** Rows of the field, by font size; bigger rows read as nearer and move a little faster. */
const FIELD_ROWS = [16, 25, 18, 30, 15, 22, 27, 17, 24, 19, 28, 16, 21, 26, 18];
const PER_ROW = 9;
const LIGHT_EVERY = 2800;

interface Lit { key: string; row: number; posting: Posting; x: number; y: number | null; width: number }

/**
 * Today's real postings drifting past in faint rows: the noise. Every few
 * seconds one row stops and a posting in it lights up and opens as a card,
 * as it would come through to someone it fits; pointing at one does the same.
 * Decorative (the same postings are listed under Jobs added today): hidden
 * from assistive tech, and the faint text is drawn from data-text by CSS, so
 * it is not page text that search engines index or contrast checks read. The rows move on the compositor, stop while
 * off screen, and stand still under reduced motion.
 */
function PostingField({ postings, live, className }: { postings: Posting[]; live: boolean; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const pointing = useRef(false);
  const [lit, setLit] = useState<Lit | null>(null);

  const rows = useMemo(
    () =>
      FIELD_ROWS.map((size, r) => {
        const start = (r * 7) % postings.length;
        const picks = Array.from({ length: Math.min(PER_ROW, postings.length) }, (_, i) => (start + i) % postings.length);
        return { size, picks, seconds: Math.round(150 + (31 - size) * 5), reverse: r % 2 === 1 };
      }),
    [postings],
  );

  const light = useCallback(
    (el: HTMLElement) => {
      const field = ref.current;
      if (!field || !live) return;
      const posting = postings[Number(el.dataset.index)];
      const f = field.getBoundingClientRect(), r = el.getBoundingClientRect();
      const column = field.parentElement?.getBoundingClientRect();
      const right = Math.min(f.width, column ? column.right - f.left - 24 : f.width) - 8;
      const width = Math.min(304, f.width - 16), height = posting.sponsors ? 124 : 98;
      const x = Math.min(Math.max(r.left - f.left, 8), right - width);
      const below = r.bottom - f.top + 10, above = r.top - f.top - 10 - height;
      const y = below + height < f.height - 4 ? below : above > 4 ? above : null;
      setLit({ key: el.dataset.key!, row: Number(el.dataset.row), posting, x, y, width });
    },
    [live, postings],
  );

  useEffect(() => {
    const field = ref.current;
    if (!field || !live) return;
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    let onScreen = true, lastRow = -1;
    const seen = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => {
      onScreen = e.isIntersecting;
      field.toggleAttribute('data-offscreen', !onScreen);
    });
    seen?.observe(field);
    const pick = () => {
      if (!onScreen || pointing.current || document.hidden) return;
      const f = field.getBoundingClientRect();
      const fits = [...field.querySelectorAll<HTMLElement>('[data-key]')].filter((el) => {
        const r = el.getBoundingClientRect();
        const left = f.width > 640 ? f.width * 0.26 : 12;
        const roomForCard = r.bottom + 112 < f.bottom || r.top - 112 > f.top;
        return Number(el.dataset.row) !== lastRow && r.width > 0 && r.width < f.width * 0.7 && roomForCard
          && r.left > f.left + left && r.right < f.right - 12 && r.top > f.top + f.height * 0.08 && r.bottom < f.bottom - f.height * 0.08;
      });
      const paid = fits.filter((el) => postings[Number(el.dataset.index)].pay);
      const pool = paid.length ? paid : fits;
      if (!pool.length) return;
      const el = pool[Math.floor(Math.random() * pool.length)];
      lastRow = Number(el.dataset.row);
      light(el);
    };
    const first = window.setTimeout(pick, 700);
    const every = still ? 0 : window.setInterval(pick, LIGHT_EVERY);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(every);
      seen?.disconnect();
    };
  }, [live, light, postings]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={clsx('hero-field relative', className)}
      onPointerOver={(e) => {
        if (e.pointerType !== 'mouse') return;
        const el = (e.target as HTMLElement).closest<HTMLElement>('[data-key]');
        if (!el) return;
        pointing.current = true;
        if (el.dataset.key !== lit?.key) light(el);
      }}
      onPointerLeave={() => {
        pointing.current = false;
      }}
    >
      <div className="hero-field-rows flex h-full flex-col justify-center">
        {rows.map((row, r) => (
          <div
            key={r}
            className={clsx('hero-field-row', lit?.row === r && 'is-held')}
            data-reverse={row.reverse || undefined}
            style={{ '--row-size': `${row.size}px`, '--row-ink': `${21 - (row.size - 15) * 0.4}%`, '--field-seconds': `${row.seconds}s` } as CSSProperties}
          >
            <div className="hero-field-track">
              {[0, 1].map((copy) =>
                row.picks.map((index, i) => {
                  const key = `${r}:${copy}:${i}`;
                  const p = postings[index];
                  return (
                    <span key={key} data-key={key} data-row={r} data-index={index} className={clsx('hero-field-item', lit?.key === key && 'is-lit')}>
                      <span className="hero-field-title" data-text={p.title} />
                      {p.company && <span className="hero-field-company" data-text={p.company} />}
                    </span>
                  );
                }),
              )}
            </div>
          </div>
        ))}
      </div>
      {lit && lit.y !== null && (
        <PostingCard key={lit.key} posting={lit.posting} className="anim-rise absolute z-10" style={{ left: lit.x, top: lit.y, width: lit.width }} />
      )}
    </div>
  );
}

function HeroText({ stats, live, updated }: { stats: HeroStats; live: boolean; updated: string | null }) {
  return (
    <div className="relative z-10 max-w-[36rem]">
      <p className="flex items-center gap-2 text-sm text-muted">
        <span className={clsx('size-1.5 shrink-0 rounded-full', live ? 'bg-good' : 'bg-faint')} aria-hidden="true" />
        {updated ? `Updated ${updated} from company career pages` : 'Straight from company career pages'}
      </p>
      <h1
        className="mt-4 text-[2.75rem] leading-[1.02] font-semibold tracking-[-0.035em] text-balance text-text sm:text-[3.6rem] lg:text-[4.1rem] xl:text-[4.5rem]"
      >
        Find the jobs that fit you.{' '}
        <span className="block w-fit bg-gradient-to-r from-accent to-accent-2 bg-clip-text text-transparent">Skip the noise.</span>
      </h1>
      <p className="mt-5 max-w-lg text-base leading-relaxed text-muted">
        Wera watches {stats.companies.toLocaleString()} company career pages every day, scores open roles against your resume
        with plain reasons, and pairs every employer with real US wage and H-1B sponsorship data.
      </p>
      <div className="mt-7 flex flex-wrap items-center gap-3">
        <Link to="/signup" className={CTA}>Get started, it's free <ArrowRight className="size-4" /></Link>
        <a href="#how" className={GHOST}>See how it works</a>
      </div>
      <div className="mt-10 grid max-w-lg grid-cols-2 gap-x-6 gap-y-4 border-t border-border pt-6 sm:grid-cols-4">
        <Stat value={stats.companies.toLocaleString()} label="Companies" />
        <Stat value={compact(stats.open_jobs)} label="Open jobs" />
        <Stat value={String(stats.industries)} label="Industries" />
        <Stat value={compact(stats.h1b_filings)} label="DOL filings" />
      </div>
    </div>
  );
}

export function Hero({ stats }: { stats: HeroStats }) {
  const feed = useRecentJobs();
  const jobs = useMemo(() => feed.data?.jobs ?? [], [feed.data]);
  const postings = useMemo(() => jobs.map(toPosting), [jobs]);
  const live = postings.length >= 6;
  const newest = jobs.reduce<number>((m, j) => Math.max(m, Date.parse(j.first_seen_at) || 0), 0);
  const updated = freshAge(newest);

  return (
    <section className="relative overflow-hidden">
      <div className="mx-auto max-w-6xl px-4 pt-6 pb-14 sm:px-6 sm:pt-8 lg:flex lg:min-h-[42rem] lg:items-center lg:py-20">
        <PostingField
          postings={live ? postings : SAMPLE}
          live={live}
          className="-mx-4 mb-8 h-56 sm:-mx-6 lg:absolute lg:inset-y-0 lg:right-0 lg:mx-0 lg:mb-0 lg:h-auto lg:w-[53%]"
        />
        <HeroText stats={stats} live={live} updated={updated} />
      </div>
    </section>
  );
}
