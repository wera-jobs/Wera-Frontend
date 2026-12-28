import { useDeferredValue, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { LoaderCircle, Search } from 'lucide-react';
import { api, ApiError } from '../api/client';
import { compact, wage } from '../lib/format';

interface PublicEmployerHit {
  key: string;
  name: string;
  filings: number;
  median_wage: number | null;
}

interface PublicH1BSummary {
  key: string;
  name: string;
  filings: number;
  new_hires: number;
  wage_median: number | null;
  levels: Count[];
  titles: Count[];
  /** The filings' dates: the first and the last day they were decided. */
  period?: { to: string | null };
}

/** A wage level (I to IV) or a job title, with how many filings it has and their middle wage. */
interface Count {
  label: string;
  filings: number;
  median_wage: number | null;
}

/** Employers to start from, by their key in the filings. */
const QUICK_PICKS = [
  { name: 'Stripe', key: 'stripe' },
  { name: 'NVIDIA', key: 'nvidia' },
  { name: 'Datadog', key: 'datadog' },
  { name: 'JPMorgan Chase', key: 'jpmorgan chase and co' },
  { name: 'Mayo Clinic', key: 'mayo clinic' },
];

const LEVELS = ['I', 'II', 'III', 'IV'];

/** Interactive US DOL wage and H-1B sponsorship lookup, from the public filings. Every figure shown is the API's: with none, it shows none. */
export function SponsorLookup({ totalEmployers }: { totalEmployers: string }) {
  const [query, setQuery] = useState('');
  const deferred = useDeferredValue(query.trim());
  const [picked, setPicked] = useState(QUICK_PICKS[0].key);

  const searchQ = useQuery({
    queryKey: ['public-h1b-employers', deferred],
    queryFn: () => api<{ employers: PublicEmployerHit[] }>(`/api/public/h1b/employers?q=${encodeURIComponent(deferred)}`),
    enabled: deferred.length >= 2,
    staleTime: 10 * 60_000,
    retry: false,
  });

  const detailQ = useQuery({
    queryKey: ['public-h1b-employer', picked],
    queryFn: () => api<PublicH1BSummary>(`/api/public/h1b/employer?key=${encodeURIComponent(picked)}`),
    staleTime: 30 * 60_000,
    retry: false,
  });

  const searching = query.trim().length >= 2;
  const hits = searching ? searchQ.data?.employers ?? [] : [];
  const rateLimited = (searchQ.error instanceof ApiError && searchQ.error.status === 429)
    || (detailQ.error instanceof ApiError && detailQ.error.status === 429);

  const detail = detailQ.data;
  // In order, whichever has the most filings; a level nobody filed at is left out.
  const levels = (detail?.levels ?? []).filter((l) => LEVELS.includes(l.label) && l.median_wage).sort((a, b) => LEVELS.indexOf(a.label) - LEVELS.indexOf(b.label));
  const until = detail?.period?.to ? new Date(detail.period.to).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const topPay = Math.max(1, ...levels.map((l) => l.median_wage ?? 0));

  return (
    <div className="rounded-xl border border-border bg-surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-[11px] tracking-wider text-faint uppercase">
          Employer lookup
        </span>
        <span className="font-mono text-[11px] text-faint">{totalEmployers} US employers</span>
      </div>

      <label className="relative mt-3 block">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search any US employer (Stripe, Deloitte, Mayo Clinic…)"
          aria-label="Look up an employer"
          className="w-full rounded-lg border border-border bg-bg py-2 pr-3 pl-9 text-sm text-text placeholder:text-faint focus:border-accent focus:outline-none"
        />
      </label>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {QUICK_PICKS.map(({ name, key }) => {
          const isActive = picked === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={isActive}
              onClick={() => {
                setQuery('');
                setPicked(key);
              }}
              className={clsx(
                'rounded-md border px-2.5 py-1 text-xs transition-colors',
                isActive
                  ? 'border-accent/50 bg-accent/10 font-medium text-text'
                  : 'border-border bg-bg/60 text-muted hover:border-text/30 hover:text-text',
              )}
            >
              {name}
            </button>
          );
        })}
      </div>

      {hits.length > 0 && (
        <ul className="mt-3 max-h-40 divide-y divide-border overflow-y-auto rounded-lg border border-border bg-bg/60 text-xs">
          {hits.slice(0, 6).map((hit) => (
            <li key={hit.key}>
              <button
                type="button"
                onClick={() => setPicked(hit.key)}
                className={clsx(
                  'flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition-colors hover:bg-surface-2/60',
                  picked === hit.key && 'bg-accent/10 text-accent',
                )}
              >
                <span className="truncate font-medium text-text">{hit.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-muted">
                  {compact(hit.filings)} filed{hit.median_wage ? ` · ${wage(hit.median_wage)}` : ''}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {rateLimited && (
        <p className="mt-3 text-xs text-warn">
          Preview lookup limit reached. Create a free account for unlimited employer lookups.
        </p>
      )}

      {searching && !rateLimited && deferred === query.trim() && !searchQ.isFetching && hits.length === 0 && (
        <p className="mt-3 text-xs text-muted" role="status">
          {searchQ.isError ? 'The search did not answer. Try again in a moment.' : `No H-1B filings found for “${query.trim()}”.`}
        </p>
      )}

      {detailQ.isLoading ? (
        <div className="mt-5 flex items-center justify-center gap-2 border-t border-border py-10 text-xs text-muted">
          <LoaderCircle className="size-4 animate-spin text-accent" /> Loading DOL filings…
        </div>
      ) : !detail ? (
        !rateLimited && (
          <p className="mt-5 border-t border-border py-10 text-center text-xs text-muted">
            The filings could not be loaded. Pick an employer to try again.
          </p>
        )
      ) : (
        <div className="mt-5 border-t border-border pt-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <h3 className="text-lg font-semibold tracking-tight text-text">{detail.name || picked}</h3>
              <p className="text-xs text-faint">US DOL certified LCA disclosures</p>
            </div>
            <div className="flex gap-5">
              <div>
                <div className="font-mono text-base font-semibold text-text">{detail.filings.toLocaleString()}</div>
                <div className="text-[11px] text-faint">certified filings{until && `, year to ${until}`}</div>
              </div>
              <div>
                <div className="font-mono text-base font-semibold text-accent">{wage(detail.wage_median)}</div>
                <div className="text-[11px] text-faint">median base</div>
              </div>
            </div>
          </div>

          {levels.length > 0 && (
            <div className="mt-5 space-y-2">
              <div className="text-[11px] font-medium text-muted">Median base wage by DOL level</div>
              {levels.map((lv) => (
                <div key={lv.label} className="flex items-center gap-3 text-xs">
                  <span className="w-14 shrink-0 whitespace-nowrap font-mono text-[11px] text-faint">Lvl {lv.label}</span>
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-2">
                    <div
                      className="h-full rounded-full bg-accent/80 transition-all duration-300"
                      style={{ width: `${Math.round(((lv.median_wage ?? 0) / topPay) * 100)}%` }}
                    />
                  </div>
                  <span className="w-12 text-right font-mono text-xs text-text">{wage(lv.median_wage)}</span>
                </div>
              ))}
            </div>
          )}

          {detail.titles.length > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-1.5 border-t border-border pt-4">
              <span className="mr-1 text-[11px] text-faint">Common titles:</span>
              {detail.titles.map((t) => (
                <span key={t.label} className="rounded-md bg-surface-2 px-2 py-0.5 text-[11px] text-muted">
                  {t.label}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
