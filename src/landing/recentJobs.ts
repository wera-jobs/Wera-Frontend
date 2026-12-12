import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

/** One posting from GET /api/public/recent-jobs: the newest roles, one per company, across industries. */
export interface ApiRecentJob {
  id: number;
  title: string;
  company_id: number;
  company: string;
  industry: string;
  logo_url?: string;
  location: string;
  work_mode: string;
  pay_min: number | null;
  pay_max: number | null;
  pay_currency: string | null;
  pay_period: 'hour' | 'year' | null;
  sponsorship: string;
  h1b_filer: boolean;
  source: string;
  first_seen_at: string;
}

export const WORK_MODE_LABEL: Record<string, string> = { remote: 'Remote', hybrid: 'Hybrid', onsite: 'On-site' };

/** The job board a company's career page runs on. */
export const SOURCE_LABEL: Record<string, string> = {
  greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', workday: 'Workday',
  smartrecruiters: 'SmartRecruiters', workable: 'Workable', rippling: 'Rippling', oracle: 'Oracle',
};

/** The landing page's live feed. The hero and Jobs added today share one request. */
export function useRecentJobs() {
  return useQuery({
    queryKey: ['public-recent-jobs'],
    queryFn: () => api<{ jobs: ApiRecentJob[] }>('/api/public/recent-jobs'),
    staleTime: 10 * 60_000,
    retry: false,
  });
}
