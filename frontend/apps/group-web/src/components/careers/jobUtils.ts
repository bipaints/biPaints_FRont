/**
 * Small helpers shared by the Careers page, job cards and the job drawer.
 */

import type { Job } from '../../api/careers';

/** CSS class for a business badge colour, e.g. "BI Paints" -> "cr-biz cr-biz-paints". */
export function businessClass(business: string): string {
  const name = business.toLowerCase();
  if (name.includes('paint')) return 'cr-biz cr-biz-paints';
  if (name.includes('modular') || name.includes('interior')) return 'cr-biz cr-biz-modular';
  if (name.includes('electronic')) return 'cr-biz cr-biz-electronics';
  if (name.includes('agri')) return 'cr-biz cr-biz-agriculture';
  if (name.includes('homeo')) return 'cr-biz cr-biz-homeopathic';
  return 'cr-biz cr-biz-engineering';
}

/** "2026-12-08T10:00:00" -> "Posted 3 days ago" */
export function postedAgo(iso: string): string {
  // SQLite returns times without a timezone; they are UTC, so add "Z".
  const withZone = /Z|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`;
  const days = Math.floor((Date.now() - new Date(withZone).getTime()) / 86_400_000);
  if (days <= 0) return 'Posted today';
  if (days === 1) return 'Posted yesterday';
  if (days < 30) return `Posted ${days} days ago`;
  return `Posted ${new Date(withZone).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}`;
}

/** "Sales, Excel ,Hindi" -> ["Sales", "Excel", "Hindi"] */
export function skillList(job: Job): string[] {
  return (job.skills ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Multi-line text -> list of bullet points (removes "-", "•", "*" at the start). */
export function toBullets(text: string | null | undefined): string[] {
  return (text ?? '')
    .split('\n')
    .map((line) => line.replace(/^\s*[-•*]\s*/, '').trim())
    .filter(Boolean);
}
