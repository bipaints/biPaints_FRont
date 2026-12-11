/**
 * OpenPositions — the "Find your next role" section of the Careers page.
 *
 *   heading + "N open roles" pill
 *   job cards (JobCard: title, business, experience/location/type, 1-line summary, Apply Now)
 *   click a card -> JobDetailDrawer (full description; link /careers?job=<id>)
 *   Apply Now    -> ApplyJobModal (with the "already applied" popup inside)
 *   loading skeleton + empty state
 *
 * Jobs come LIVE from the Careers API (only jobs HR marked as open).
 * The rest of the Careers page (hero, Life at BI, Why BI Group) is in
 * pages/Careers.jsx and is not affected by this component.
 */

import { useEffect, useState } from 'react';
import { BriefcaseBusiness } from 'lucide-react';
import { getOpenJobs } from '../../api/careers';
import type { Job } from '../../api/careers';
import { useLanguage } from '../../context/LanguageContext';
import ApplyJobModal from '../ApplyJobModal';
import JobCard, { JobCardSkeleton } from './JobCard';
import JobDetailDrawer from './JobDetailDrawer';
import '../../pages/careers.css';

/** Change the address bar without reloading (so a job link can be shared). */
function setJobInUrl(jobId: number | null) {
  const url = jobId === null ? '/careers' : `/careers?job=${jobId}`;
  window.history.replaceState(null, '', url);
}

export default function OpenPositions() {
  const { t } = useLanguage();
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [detailJob, setDetailJob] = useState<Job | null>(null); // drawer open = a job
  const [applyJobId, setApplyJobId] = useState<number | null>(null); // popup open = a job id

  // Load the open jobs once. If the link was /careers?job=5, open that job.
  useEffect(() => {
    let active = true; // ignore the answer if the page was left meanwhile
    getOpenJobs()
      .then((data) => {
        if (!active) return;
        setJobs(data);
        const wanted = Number(new URLSearchParams(window.location.search).get('job'));
        const job = data.find((j) => j.id === wanted);
        if (job) setDetailJob(job);
      })
      .catch((err) => active && setLoadError(err.message))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  function openDetails(job: Job) {
    setDetailJob(job);
    setJobInUrl(job.id);
  }
  function closeDetails() {
    setDetailJob(null);
    setJobInUrl(null);
  }

  /** "View Other Jobs" (already-applied popup): close everything, show the list. */
  function backToJobs() {
    setApplyJobId(null);
    closeDetails();
    // Wait one frame so the page can scroll again after the popups close.
    window.requestAnimationFrame(() => document.getElementById('open-positions')?.scrollIntoView({ behavior: 'smooth' }));
  }

  return (
    <section id="open-positions" className="cr-page cr-jobs-section">
      <div className="cr-container">
        <div className="cr-jobs-head">
          <div>
            <p className="cr-section-eyebrow">{t('careers.jobsEyebrow')}</p>
            <h2 className="cr-section-title">{t('careers.jobsHeading')}</h2>
          </div>
          {!loading && !loadError && jobs.length > 0 && (
            <span className="cr-count-pill">
              <BriefcaseBusiness size={18} aria-hidden="true" />
              {jobs.length} open {jobs.length === 1 ? 'role' : 'roles'}
            </span>
          )}
        </div>

        <div className="cr-job-grid">
          {loading && [1, 2, 3, 4].map((n) => <JobCardSkeleton key={n} />)}

          {!loading && loadError && (
            <div className="cr-empty" role="alert">
              <h3>We could not load the open positions</h3>
              <p>Please check your internet connection and refresh the page in a minute.</p>
            </div>
          )}

          {!loading && !loadError && jobs.length === 0 && (
            <div className="cr-empty">
              <div className="cr-empty-icon">
                <BriefcaseBusiness size={26} aria-hidden="true" />
              </div>
              <h3>No open positions right now</h3>
              <p>New roles are added regularly — please check back soon.</p>
            </div>
          )}

          {!loading && jobs.map((job) => <JobCard key={job.id} job={job} onView={openDetails} onApply={(j) => setApplyJobId(j.id)} />)}
        </div>
      </div>

      {/* Job details drawer */}
      {detailJob && <JobDetailDrawer job={detailJob} onClose={closeDetails} onApply={(j) => setApplyJobId(j.id)} paused={applyJobId !== null} />}

      {/* Apply popup (above the drawer) */}
      {applyJobId !== null && (
        <ApplyJobModal jobs={jobs} initialJobId={applyJobId} onClose={() => setApplyJobId(null)} onBackToJobs={backToJobs} />
      )}
    </section>
  );
}
