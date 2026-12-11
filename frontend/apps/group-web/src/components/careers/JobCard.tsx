/**
 * JobCard — one job in the Careers grid. Kept deliberately simple:
 *   1. Role title (largest, bold)
 *   2. Business badge (soft colour)
 *   3. Experience pill (amber) + Location + Job type, in one row
 *   4. One-line summary
 *   5. "Apply Now" (full width on phones)
 *
 * Skills and the posted date are shown in the job details drawer only.
 * Clicking anywhere on the card (except Apply Now) opens the details.
 */

import type { MouseEvent } from 'react';
import { Briefcase, Clock, MapPin } from 'lucide-react';
import type { Job } from '../../api/careers';
import { businessClass } from './jobUtils';

interface Props {
  job: Job;
  onView: (job: Job) => void;
  onApply: (job: Job) => void;
}

export default function JobCard({ job, onView, onApply }: Props) {
  /** Click on the card background -> details (buttons handle their own clicks). */
  function handleCardClick(e: MouseEvent<HTMLElement>) {
    if ((e.target as HTMLElement).closest('button')) return;
    onView(job);
  }

  return (
    <article className="cr-job-card cr-job-card-clickable" aria-labelledby={`cr-job-${job.id}`} onClick={handleCardClick}>
      {/* 1. Role title — a real button, so keyboard users can open the details too */}
      <h3 className="cr-job-title" id={`cr-job-${job.id}`}>
        <button type="button" onClick={() => onView(job)}>
          {job.title}
        </button>
      </h3>

      {/* 2. Business badge */}
      <div>
        <span className={businessClass(job.business)}>{job.business}</span>
      </div>

      {/* 3. Experience + location + job type (icons all 16px) */}
      <div className="cr-meta">
        <span className="cr-exp-pill" title="Experience">
          <Briefcase size={16} aria-hidden="true" />
          {job.experience}
        </span>
        <span className="cr-meta-item">
          <MapPin size={16} aria-hidden="true" />
          {job.location}
        </span>
        <span className="cr-meta-item">
          <Clock size={16} aria-hidden="true" />
          {job.job_type}
        </span>
      </div>

      {/* 4. One-line summary (CSS cuts it with "…") */}
      <p className="cr-job-summary">{job.description}</p>

      {/* 5. Apply */}
      <div className="cr-job-actions">
        <button type="button" className="cr-btn cr-btn-primary" onClick={() => onApply(job)}>
          Apply Now
        </button>
      </div>
    </article>
  );
}

/** Grey placeholder card shown while jobs are loading (same shape as a card). */
export function JobCardSkeleton() {
  return (
    <div className="cr-job-card" aria-hidden="true">
      <div className="cr-skeleton" style={{ height: 24, width: '70%' }} />
      <div className="cr-skeleton" style={{ height: 20, width: 90, borderRadius: 999 }} />
      <div style={{ display: 'flex', gap: 10 }}>
        <div className="cr-skeleton" style={{ height: 24, width: 90, borderRadius: 999 }} />
        <div className="cr-skeleton" style={{ height: 24, width: 110 }} />
        <div className="cr-skeleton" style={{ height: 24, width: 80 }} />
      </div>
      <div className="cr-skeleton" style={{ height: 14, width: '90%' }} />
      <div className="cr-skeleton" style={{ height: 44, width: 160, marginTop: 6 }} />
    </div>
  );
}
