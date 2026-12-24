import { api, errorMessage } from '../api/client';
import type { AppStatus, Job, JobList } from '../api/types';
import { trackerCSV } from './csv';
import { toast } from './toast';

const PAGE = 200;

/** Every job a list query matches, a page at a time. */
export async function allJobs(query: string): Promise<Job[]> {
  const out = new Map<number, Job>();
  for (let offset = 0; ; offset += PAGE) {
    const { jobs } = await api<JobList>(`/api/jobs?${query}&sort=newest&limit=${PAGE}&offset=${offset}`);
    for (const j of jobs) out.set(j.id, j);
    if (jobs.length < PAGE) return [...out.values()];
  }
}

/** Downloads every tracked job in these stages, archived ones too, as CSV. */
export async function exportJobs(statuses: AppStatus[], name: string, keep: (job: Job) => boolean = () => true) {
  try {
    const rows: Job[] = [];
    for (const status of statuses) rows.push(...(await allJobs(`status=${status}`)));
    rows.push(...(await allJobs('archived=1')).filter((j) => j.application_status != null && statuses.includes(j.application_status)));
    const kept = rows.filter(keep);
    const url = URL.createObjectURL(new Blob([trackerCSV(kept)], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${kept.length} application${kept.length === 1 ? '' : 's'}.`);
  } catch (e) {
    toast.error(`Couldn't export: ${errorMessage(e)}`);
  }
}
