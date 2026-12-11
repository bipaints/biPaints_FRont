/**
 * JobDetailDrawer — full job details, sliding in from the right.
 *
 * Sections (only shown when HR filled them in):
 *   About the Role -> Key Responsibilities -> Requirements -> Good to Have
 *   -> What We Offer
 * Apply Now: sidebar on desktop (stays visible while reading),
 *            stuck to the bottom on phones.
 */

import { useEffect, useRef } from 'react';
import { Briefcase, CalendarDays, Clock, IndianRupee, MapPin, X } from 'lucide-react';
import type { Job } from '../../api/careers';
import { businessClass, postedAgo, skillList, toBullets } from './jobUtils';

interface Props {
  job: Job;
  onClose: () => void;
  onApply: (job: Job) => void;
  paused: boolean; // true while the Apply popup is open on top (Escape belongs to it)
}

/** A section with a heading and bullet points (hidden when empty). */
function BulletSection({ title, text }: { title: string; text: string | null | undefined }) {
  const bullets = toBullets(text);
  if (bullets.length === 0) return null;
  return (
    <section>
      <h3>{title}</h3>
      <ul>
        {bullets.map((item, i) => (
          <li key={i}>{item}</li>
        ))}
      </ul>
    </section>
  );
}

export default function JobDetailDrawer({ job, onClose, onApply, paused }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const skills = skillList(job);

  // Keep the latest values in a ref so the effect below runs only once.
  const latest = useRef({ onClose, paused });
  latest.current = { onClose, paused };

  // Open: focus the close button, stop the page behind from scrolling,
  // Escape closes (unless the Apply popup is open on top).
  useEffect(() => {
    closeRef.current?.focus();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !latest.current.paused) latest.current.onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className="cr-drawer-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="cr-drawer" role="dialog" aria-modal="true" aria-labelledby="cr-drawer-title">
        <div className="cr-drawer-top">
          <span className="cr-muted" style={{ fontSize: 14 }}>
            Job details
          </span>
          <button ref={closeRef} type="button" className="cr-icon-btn" onClick={onClose} aria-label="Close job details">
            <X size={20} />
          </button>
        </div>

        <div className="cr-drawer-scroll">
          <div className="cr-drawer-layout">
            {/* ---- Main column ---- */}
            <div>
              <header className="cr-detail-header">
                <span className={businessClass(job.business)}>{job.business}</span>
                <h2 id="cr-drawer-title">{job.title}</h2>
                <div className="cr-meta">
                  <span className="cr-exp-pill">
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
                  {job.salary && (
                    <span className="cr-meta-item">
                      <IndianRupee size={16} aria-hidden="true" />
                      {job.salary}
                    </span>
                  )}
                </div>
                {skills.length > 0 && (
                  <ul className="cr-skills" aria-label="Key skills" style={{ marginTop: 14 }}>
                    {skills.map((skill) => (
                      <li key={skill} className="cr-skill">
                        {skill}
                      </li>
                    ))}
                  </ul>
                )}
              </header>

              <div className="cr-detail-body">
                <section>
                  <h3>About the Role</h3>
                  <p>{job.description}</p>
                </section>
                <BulletSection title="Key Responsibilities" text={job.responsibilities} />
                <BulletSection title="Requirements" text={job.requirements} />
                <BulletSection title="Good to Have" text={job.good_to_have} />
                <BulletSection title="What We Offer" text={job.benefits} />
              </div>
            </div>

            {/* ---- Desktop sidebar: summary + Apply (sticky) ---- */}
            <div className="cr-detail-side">
              <ul className="cr-side-list">
                <li>
                  <Briefcase size={16} aria-hidden="true" />
                  <div>
                    <span>Experience</span>
                    <strong>{job.experience}</strong>
                  </div>
                </li>
                <li>
                  <MapPin size={16} aria-hidden="true" />
                  <div>
                    <span>Location</span>
                    <strong>{job.location}</strong>
                  </div>
                </li>
                <li>
                  <Clock size={16} aria-hidden="true" />
                  <div>
                    <span>Job type</span>
                    <strong>{job.job_type}</strong>
                  </div>
                </li>
                {job.salary && (
                  <li>
                    <IndianRupee size={16} aria-hidden="true" />
                    <div>
                      <span>Salary</span>
                      <strong>{job.salary}</strong>
                    </div>
                  </li>
                )}
                <li>
                  <CalendarDays size={16} aria-hidden="true" />
                  <div>
                    <span>Posted</span>
                    <strong>{postedAgo(job.created_at).replace('Posted ', '')}</strong>
                  </div>
                </li>
              </ul>
              <button type="button" className="cr-btn cr-btn-primary cr-btn-block" onClick={() => onApply(job)}>
                Apply Now
              </button>
            </div>
          </div>
        </div>

        {/* ---- Phones: Apply stuck to the bottom ---- */}
        <div className="cr-drawer-bottom">
          <button type="button" className="cr-btn cr-btn-primary cr-btn-block" onClick={() => onApply(job)}>
            Apply Now
          </button>
        </div>
      </aside>
    </div>
  );
}
