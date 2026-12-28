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

export type RoleCategory = 'Engineering' | 'AI & Data' | 'Product & Design' | 'Finance & Ops';

/** The category a title belongs to; null when its words don't say, and then it is only under All. */
export function classifyRole(title: string): RoleCategory | null {
  const t = title.toLowerCase();
  if (/\b(ai|ml|machine learning|data (scien\w*|analy\w*|engineer\w*)|research scien\w*|deep learning|analytics|llms?)\b/.test(t)) return 'AI & Data';
  if (/\b(product (manage\w*|design\w*|owner)|ux|ui|(graphic|visual|interaction|web|brand) design\w*|designer|art director|creative)\b/.test(t)) return 'Product & Design';
  if (/\b(financ\w*|account(ing|ants?)|operations|ops|revenue|sales|account (executive|manager)|marketing|recruit\w*|legal|counsel|hr|human resources|payroll|audit\w*|tax)\b/.test(t)) return 'Finance & Ops';
  if (/\b(engineer\w*|develop(er|ment)s?|software|sre|devops|programmer|architect|firmware|full[- ]?stack|back[- ]?end|front[- ]?end)\b/.test(t)) return 'Engineering';
  return null;
}

/** The landing page's live feed. The hero and Jobs added today share one request. */
export function useRecentJobs() {
  return useQuery({
    queryKey: ['public-recent-jobs'],
    queryFn: () => api<{ jobs: ApiRecentJob[] }>('/api/public/recent-jobs'),
    staleTime: 10 * 60_000,
    retry: false,
  });
}
