/**
 * AdminCareers — /admin/careers  (HR admin page; nav bar person icon -> here)
 *
 * Not logged in -> login form only (nothing private is loaded).
 * Logged in     -> summary cards + tabs:
 *   Applications  search, filter by job/status, "View" = resume preview popup
 *                 (status + download inside), quick status change in the list
 *   Jobs          "+ New job" form, all jobs with application counts, Close/Reopen
 *   Team          (main admin only) add / deactivate HR admins, new password
 *
 * Jobs and applications are loaded ONCE when the page opens (traffic is low),
 * then searched/filtered in the browser, so filtering is instant.
 *
 * The login token is kept in sessionStorage: it is forgotten when the browser
 * tab is closed (safer on shared office computers). It also expires after
 * 8 hours on the server; then any request answers 401 and we show the login.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Eye, Plus, RefreshCw, Search, Trash2 } from 'lucide-react';
import {
  APPLICATION_STATUSES,
  ApiError,
  BUSINESSES,
  JOB_TYPES,
  adminCreateJob,
  adminDeleteApplication,
  adminDownloadResume,
  adminListApplications,
  adminListJobs,
  adminSetJobOpen,
  adminUpdateJob,
  adminSetStatus,
  hrLogin,
  teamAdd,
  teamList,
  teamUpdate,
} from '../api/careers';
import type { AdminSession, Application, ApplicationStatus, Job, NewJob, TeamMember } from '../api/careers';
import ResumePreviewModal from '../components/ResumePreviewModal';
import DeleteApplicationModal from '../components/careers/DeleteApplicationModal';
import StorageMeter from '../components/careers/StorageMeter';
import PasswordInput from '../components/ui/PasswordInput';
import './careers.css';

const SESSION_KEY = 'bi_careers_admin';

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

/** "2026-12-11T05:00:00" -> "11 Dec 2026, 10:30 am" (Indian time). */
function formatDate(iso: string | null): string {
  if (!iso) return '';
  // SQLite returns times without a timezone; they are UTC, so add "Z".
  const withZone = /Z|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`;
  return new Date(withZone).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  });
}

/** 1536000 -> "1.5 MB" */
function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

function loadSession(): AdminSession | null {
  try {
    const saved = sessionStorage.getItem(SESSION_KEY);
    return saved ? (JSON.parse(saved) as AdminSession) : null;
  } catch {
    return null; // broken value -> just show the login
  }
}

/** Get a readable message from any error. */
function errorText(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong. Please try again.';
}

type Tab = 'applications' | 'jobs' | 'team';

// ===========================================================================
// PAGE
// ===========================================================================
export default function AdminCareers() {
  const [session, setSession] = useState<AdminSession | null>(loadSession);
  const [notice, setNotice] = useState(''); // e.g. "Session expired"

  // Page title + tell search engines NOT to index this page.
  useEffect(() => {
    const oldTitle = document.title;
    document.title = 'HR Admin – Careers | BI Group';
    const meta = document.createElement('meta');
    meta.name = 'robots';
    meta.content = 'noindex, nofollow';
    document.head.appendChild(meta);
    return () => {
      document.title = oldTitle;
      meta.remove();
    };
  }, []);

  function handleLogin(newSession: AdminSession) {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(newSession));
    setSession(newSession);
    setNotice('');
  }

  const logout = useCallback((message = '') => {
    sessionStorage.removeItem(SESSION_KEY);
    setSession(null);
    setNotice(message);
  }, []);

  // useCallback = keep the same function between renders (used in effects).
  const onError = useCallback(
    (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        logout('Your session has expired. Please log in again.');
      }
      return errorText(err);
    },
    [logout],
  );

  return (
    <main className="cr-admin">
      <div className="cr-admin-inner">
        {session ? (
          <Dashboard session={session} onError={onError} onLogout={() => logout()} />
        ) : (
          <LoginForm onLogin={handleLogin} notice={notice} />
        )}
      </div>
    </main>
  );
}

// ===========================================================================
// DASHBOARD (logged in): loads data once, shows cards + tabs
// ===========================================================================
function Dashboard({ session, onError, onLogout }: { session: AdminSession; onError: (err: unknown) => string; onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>('applications');
  const [jobs, setJobs] = useState<Job[]>([]);
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // Filters for the Applications tab live here, so the summary cards and the
  // Jobs tab ("View applications") can set them too.
  const [jobFilter, setJobFilter] = useState(''); // '' = all jobs
  const [statusFilter, setStatusFilter] = useState(''); // '' = all statuses

  // Load jobs + applications together. Promise.all = both requests at once.
  const reload = useCallback(() => {
    setLoading(true);
    setLoadError('');
    Promise.all([adminListJobs(session.token), adminListApplications(session.token)])
      .then(([jobList, applicationList]) => {
        setJobs(jobList);
        setApplications(applicationList);
      })
      .catch((err) => setLoadError(onError(err)))
      .finally(() => setLoading(false));
  }, [session.token, onError]);

  useEffect(reload, [reload]);

  // Bumped by "Refresh" so the storage meter reloads too.
  const [storageKey, setStorageKey] = useState(0);

  // Numbers for the summary cards (recalculated only when the data changes).
  const stats = useMemo(() => {
    const count = (status: ApplicationStatus) => applications.filter((a) => a.status === status).length;
    return {
      openJobs: jobs.filter((j) => j.is_open).length,
      total: applications.length,
      new: count('New'),
      shortlisted: count('Shortlisted'),
      hired: count('Hired'),
    };
  }, [jobs, applications]);

  /** Clicking a card: show the applications with that status. */
  function showApplications(status: string, jobId = '') {
    setStatusFilter(status);
    setJobFilter(jobId);
    setTab('applications');
  }

  /** Put one changed application/job back into the lists. */
  const replaceApplication = (updated: Application) => setApplications((old) => old.map((a) => (a.id === updated.id ? updated : a)));
  /** Remove a deleted application from the list (counts, jobs tab and storage meter follow). */
  const removeApplication = (id: number) => {
    setApplications((old) => old.filter((a) => a.id !== id));
    setStorageKey((k) => k + 1);
  };
  const replaceJob = (updated: Job) => setJobs((old) => old.map((j) => (j.id === updated.id ? updated : j)));

  return (
    <>
      <div className="cr-admin-top">
        <div>
          <h1 className="cr-admin-title">Careers – HR Admin</h1>
          <span className="cr-muted">
            Logged in as {session.name} ({session.email})
          </span>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="cr-btn cr-btn-outline"
            onClick={() => {
              reload();
              setStorageKey((k) => k + 1);
            }}
            disabled={loading}
            title="Load the latest data"
          >
            <RefreshCw size={15} /> Refresh
          </button>
          <button type="button" className="cr-btn cr-btn-outline" onClick={onLogout}>
            Log out
          </button>
        </div>
      </div>

      {/* Summary cards (application cards are clickable filters) */}
      <div className="cr-stats">
        <button type="button" className="cr-stat" onClick={() => setTab('jobs')}>
          <span className="cr-stat-value">{stats.openJobs}</span>
          <span className="cr-stat-label">Open jobs</span>
        </button>
        <button type="button" className="cr-stat" onClick={() => showApplications('')}>
          <span className="cr-stat-value">{stats.total}</span>
          <span className="cr-stat-label">Applications</span>
        </button>
        <button type="button" className="cr-stat cr-stat-accent" onClick={() => showApplications('New')}>
          <span className="cr-stat-value">{stats.new}</span>
          <span className="cr-stat-label">New – to review</span>
        </button>
        <button type="button" className="cr-stat" onClick={() => showApplications('Shortlisted')}>
          <span className="cr-stat-value">{stats.shortlisted}</span>
          <span className="cr-stat-label">Shortlisted</span>
        </button>
        <button type="button" className="cr-stat" onClick={() => showApplications('Hired')}>
          <span className="cr-stat-value">{stats.hired}</span>
          <span className="cr-stat-label">Hired</span>
        </button>
      </div>

      {/* Storage meter (+ cleanup for the main admin) */}
      <StorageMeter session={session} onError={onError} refreshKey={storageKey} onCleaned={reload} />

      <div className="cr-tabs" role="tablist">
        <button type="button" role="tab" className="cr-tab" aria-selected={tab === 'applications'} onClick={() => setTab('applications')}>
          Applications
        </button>
        <button type="button" role="tab" className="cr-tab" aria-selected={tab === 'jobs'} onClick={() => setTab('jobs')}>
          Jobs
        </button>
        {/* The Team tab is shown only to the main admin (the server also checks). */}
        {session.role === 'owner' && (
          <button type="button" role="tab" className="cr-tab" aria-selected={tab === 'team'} onClick={() => setTab('team')}>
            Team
          </button>
        )}
      </div>

      {loadError && <div className="cr-alert cr-alert-error">{loadError}</div>}

      {tab === 'applications' && (
        <ApplicationsTab
          session={session}
          onError={onError}
          loading={loading}
          jobs={jobs}
          applications={applications}
          jobFilter={jobFilter}
          setJobFilter={setJobFilter}
          statusFilter={statusFilter}
          setStatusFilter={setStatusFilter}
          onApplicationChanged={replaceApplication}
          onApplicationDeleted={removeApplication}
        />
      )}
      {tab === 'jobs' && (
        <JobsTab
          session={session}
          onError={onError}
          loading={loading}
          jobs={jobs}
          applications={applications}
          onJobCreated={(job) => setJobs((old) => [job, ...old])}
          onJobChanged={replaceJob}
          onViewApplications={(jobId) => showApplications('', String(jobId))}
        />
      )}
      {tab === 'team' && session.role === 'owner' && <TeamTab session={session} onError={onError} />}
    </>
  );
}

// ===========================================================================
// LOGIN
// ===========================================================================
function LoginForm({ onLogin, notice }: { onLogin: (s: AdminSession) => void; notice: string }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      setError('Please enter your email/username and password.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onLogin(await hrLogin(username.trim(), password));
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="cr-card cr-login">
      <h1 className="cr-card-title">HR Login</h1>
      <p className="cr-muted" style={{ marginTop: -8, marginBottom: 16 }}>
        For the BI Group HR team. Candidates do not need an account — apply on the Careers page.
      </p>
      <form className="cr-form" onSubmit={handleSubmit} noValidate>
        {notice && <div className="cr-alert cr-alert-error">{notice}</div>}
        {error && (
          <div className="cr-alert cr-alert-error" role="alert">
            {error}
          </div>
        )}
        <div className="cr-field">
          <label className="cr-label" htmlFor="cr-login-user">
            Email / Username
          </label>
          <input id="cr-login-user" className="cr-input" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} />
        </div>
        <div className="cr-field">
          <label className="cr-label" htmlFor="cr-login-pass">
            Password
          </label>
          <PasswordInput id="cr-login-pass" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </div>
        <button type="submit" className="cr-btn cr-btn-primary" disabled={busy}>
          {busy ? 'Logging in… (first try can take up to a minute)' : 'Log in'}
        </button>
      </form>
    </div>
  );
}

// ===========================================================================
// APPLICATIONS TAB
// ===========================================================================
interface ApplicationsTabProps {
  session: AdminSession;
  onError: (err: unknown) => string;
  loading: boolean;
  jobs: Job[];
  applications: Application[];
  jobFilter: string;
  setJobFilter: (value: string) => void;
  statusFilter: string;
  setStatusFilter: (value: string) => void;
  onApplicationChanged: (application: Application) => void;
  onApplicationDeleted: (id: number) => void;
}

function ApplicationsTab(props: ApplicationsTabProps) {
  const { session, onError, loading, jobs, applications, jobFilter, setJobFilter, statusFilter, setStatusFilter, onApplicationChanged, onApplicationDeleted } = props;
  const [search, setSearch] = useState('');
  const [previewIndex, setPreviewIndex] = useState<number | null>(null); // popup open = a number

  // The list after search + filters (newest first, as the server sent it).
  const visible = useMemo(() => {
    const term = search.trim().toLowerCase();
    return applications.filter(
      (a) =>
        (!jobFilter || String(a.job_id) === jobFilter) &&
        (!statusFilter || a.status === statusFilter) &&
        (!term || a.full_name.toLowerCase().includes(term) || a.email.includes(term) || a.mobile.includes(term)),
    );
  }, [applications, jobFilter, statusFilter, search]);

  async function changeStatus(application: Application, status: ApplicationStatus) {
    try {
      onApplicationChanged(await adminSetStatus(session.token, application.id, status));
    } catch (err) {
      window.alert(onError(err));
    }
  }

  // Delete: the popup asks first; the row disappears only after the server says OK.
  const [toDelete, setToDelete] = useState<Application | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteMessage, setDeleteMessage] = useState<{ ok: boolean; text: string } | null>(null);

  async function confirmDelete() {
    if (!toDelete || deleting) return;
    const target = toDelete;
    setDeleting(true);
    try {
      await adminDeleteApplication(session.token, target.id);
      onApplicationDeleted(target.id);
      setDeleteMessage({ ok: true, text: `${target.full_name}'s application was deleted.` });
    } catch (err) {
      // Keep the row; a 404 means it is already gone, so the list is stale
      setDeleteMessage({ ok: false, text: onError(err) });
    } finally {
      setDeleting(false);
      setToDelete(null);
    }
  }

  async function download(application: Application) {
    try {
      await adminDownloadResume(session.token, application);
    } catch (err) {
      window.alert(onError(err));
    }
  }

  const hasFilters = Boolean(search || jobFilter || statusFilter);

  return (
    <section className="cr-card">
      <div className="cr-toolbar">
        <h2 className="cr-card-title" style={{ margin: 0, marginRight: 'auto' }}>
          Applications ({visible.length}
          {hasFilters ? ` of ${applications.length}` : ''})
        </h2>
      </div>

      {/* Search + filters */}
      <div className="cr-toolbar">
        <div className="cr-search" style={{ position: 'relative' }}>
          <Search size={15} style={{ position: 'absolute', left: 12, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }} />
          <input
            className="cr-input"
            style={{ paddingLeft: 34 }}
            type="search"
            placeholder="Search name, email or mobile"
            aria-label="Search applications"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <select className="cr-select" aria-label="Filter by job" value={jobFilter} onChange={(e) => setJobFilter(e.target.value)}>
          <option value="">All jobs</option>
          {jobs.map((job) => (
            <option key={job.id} value={job.id}>
              {job.title} — {job.business}
              {job.is_open ? '' : ' (closed)'}
            </option>
          ))}
        </select>
        <select className="cr-select" style={{ minWidth: 150 }} aria-label="Filter by status" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All statuses</option>
          {APPLICATION_STATUSES.map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        {hasFilters && (
          <button
            type="button"
            className="cr-link-btn"
            onClick={() => {
              setSearch('');
              setJobFilter('');
              setStatusFilter('');
            }}
          >
            Clear filters
          </button>
        )}
      </div>

      {deleteMessage && (
        <div className={`cr-alert ${deleteMessage.ok ? 'cr-alert-success' : 'cr-alert-error'}`} role="status" style={{ marginBottom: 12 }}>
          {deleteMessage.text}
        </div>
      )}

      {loading && <p className="cr-muted">Loading…</p>}
      {!loading && visible.length === 0 && (
        <p className="cr-muted">{applications.length === 0 ? 'No applications yet.' : 'No applications match these filters.'}</p>
      )}

      {!loading && visible.length > 0 && (
        <div className="cr-table-wrap">
          <table className="cr-table">
            <thead>
              <tr>
                <th>Received</th>
                <th>Candidate</th>
                <th>Position</th>
                <th>Resume</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((a, i) => (
                <tr key={a.id} className={a.status === 'New' ? 'cr-row-new' : undefined}>
                  <td style={{ whiteSpace: 'nowrap' }}>{formatDate(a.created_at)}</td>
                  <td>
                    <strong>{a.full_name}</strong>
                    <div>
                      <a href={`mailto:${a.email}`}>{a.email}</a>
                    </div>
                    <div>
                      <a href={`tel:+91${a.mobile}`}>+91 {a.mobile}</a>
                    </div>
                    {a.remarks && (
                      <div className="cr-muted" style={{ maxWidth: 280, marginTop: 4 }} title={a.remarks}>
                        “{a.remarks.length > 80 ? `${a.remarks.slice(0, 80)}…` : a.remarks}”
                      </div>
                    )}
                  </td>
                  <td>
                    {a.job_title}
                    <div className="cr-muted">{a.business}</div>
                  </td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <button type="button" className="cr-btn cr-btn-primary cr-btn-small" onClick={() => setPreviewIndex(i)}>
                      <Eye size={14} /> View
                    </button>{' '}
                    {a.resume_removed_at ? (
                      // The file was removed by the storage cleanup; the details stay.
                      <div className="cr-muted" style={{ marginTop: 4 }}>
                        Resume removed (cleanup)
                      </div>
                    ) : (
                      <>
                        <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={() => download(a)}>
                          Download
                        </button>
                        <div className="cr-muted">{formatSize(a.resume_size)}</div>
                      </>
                    )}
                  </td>
                  <td>
                    <select
                      className={`cr-select cr-status-select cr-status-${a.status.toLowerCase()}`}
                      aria-label={`Change status for ${a.full_name}`}
                      value={a.status}
                      onChange={(e) => changeStatus(a, e.target.value as ApplicationStatus)}
                    >
                      {APPLICATION_STATUSES.map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                    {a.status_updated_by && <div className="cr-muted">by {a.status_updated_by}</div>}
                  </td>
                  <td>
                    <button
                      type="button"
                      className="cr-btn cr-btn-outline cr-btn-small"
                      title="Delete application"
                      aria-label={`Delete application of ${a.full_name}`}
                      disabled={deleting && toDelete?.id === a.id}
                      onClick={() => {
                        setDeleteMessage(null);
                        setToDelete(a);
                      }}
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {toDelete && (
        <DeleteApplicationModal
          candidateName={toDelete.full_name}
          busy={deleting}
          onCancel={() => setToDelete(null)}
          onConfirm={confirmDelete}
        />
      )}

      {/* Resume preview popup ("View") */}
      {previewIndex !== null && visible[previewIndex] && (
        <ResumePreviewModal
          token={session.token}
          applications={visible}
          index={previewIndex}
          onIndexChange={setPreviewIndex}
          onStatusChange={changeStatus}
          onError={onError}
          onClose={() => setPreviewIndex(null)}
          formatDate={formatDate}
        />
      )}
    </section>
  );
}

// ===========================================================================
// JOBS TAB
// ===========================================================================
const EMPTY_JOB: NewJob = {
  title: '',
  business: '',
  location: '',
  job_type: 'Full-time',
  experience: '',
  description: '',
  responsibilities: '',
  requirements: '',
  good_to_have: '',
  benefits: '',
  skills: '',
  salary: '',
};

/** Fill the form from an existing job (for "Edit"). */
function jobToForm(job: Job): NewJob {
  return {
    title: job.title,
    business: job.business,
    location: job.location,
    job_type: job.job_type,
    experience: job.experience,
    description: job.description,
    responsibilities: job.responsibilities ?? '',
    requirements: job.requirements ?? '',
    good_to_have: job.good_to_have ?? '',
    benefits: job.benefits ?? '',
    skills: job.skills ?? '',
    salary: job.salary ?? '',
  };
}

interface JobsTabProps {
  session: AdminSession;
  onError: (err: unknown) => string;
  loading: boolean;
  jobs: Job[];
  applications: Application[];
  onJobCreated: (job: Job) => void;
  onJobChanged: (job: Job) => void;
  onViewApplications: (jobId: number) => void;
}

function JobsTab({ session, onError, loading, jobs, applications, onJobCreated, onJobChanged, onViewApplications }: JobsTabProps) {
  const [showForm, setShowForm] = useState(false);
  const [editingJob, setEditingJob] = useState<Job | null>(null); // null = creating a new job
  const [form, setForm] = useState<NewJob>(EMPTY_JOB);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [formMessage, setFormMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);

  // Applications per job: { jobId: { total, new } }
  const counts = useMemo(() => {
    const result: Record<number, { total: number; fresh: number }> = {};
    for (const a of applications) {
      const entry = (result[a.job_id] ??= { total: 0, fresh: 0 });
      entry.total += 1;
      if (a.status === 'New') entry.fresh += 1;
    }
    return result;
  }, [applications]);

  function update(field: keyof NewJob, value: string) {
    setForm((old) => ({ ...old, [field]: value }));
    setFormErrors((old) => ({ ...old, [field]: '' }));
  }

  /** Same rules as JobCreate in backend schemas.py. */
  function validate(): Record<string, string> {
    const errors: Record<string, string> = {};
    if (form.title.trim().length < 3) errors.title = 'At least 3 characters.';
    if (!form.business) errors.business = 'Choose a business.';
    if (form.location.trim().length < 2) errors.location = 'Enter a location.';
    if (!form.job_type) errors.job_type = 'Choose a job type.';
    if (!form.experience.trim()) errors.experience = 'e.g. "0-2 years" or "Freshers".';
    if (form.description.trim().length < 10) errors.description = 'At least 10 characters.';
    return errors;
  }

  /** Open the form empty ("New job") or filled with a job ("Edit"). */
  function openForm(job: Job | null) {
    setEditingJob(job);
    setForm(job ? jobToForm(job) : EMPTY_JOB);
    setFormErrors({});
    setFormMessage(null);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setFormMessage(null);
    const errors = validate();
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      if (editingJob) {
        // Edit: send the whole form; the server changes only what differs.
        const job = await adminUpdateJob(session.token, editingJob.id, form);
        onJobChanged(job);
        setFormMessage({ ok: true, text: `Job "${job.title}" updated.` });
      } else {
        const job = await adminCreateJob(session.token, form);
        onJobCreated(job);
        setFormMessage({ ok: true, text: `Job "${job.title}" created. It is now visible on the Careers page.` });
      }
      setForm(EMPTY_JOB);
      setEditingJob(null);
      setShowForm(false);
    } catch (err) {
      if (err instanceof ApiError) setFormErrors(err.fieldErrors);
      setFormMessage({ ok: false, text: onError(err) });
    } finally {
      setSaving(false);
    }
  }

  async function toggleOpen(job: Job) {
    const action = job.is_open ? 'Close' : 'Reopen';
    const effect = job.is_open ? 'It will disappear from the Careers page.' : 'It will appear on the Careers page again.';
    if (!window.confirm(`${action} "${job.title}"?\n${effect}`)) return;
    try {
      onJobChanged(await adminSetJobOpen(session.token, job.id, !job.is_open));
    } catch (err) {
      window.alert(onError(err));
    }
  }

  return (
    <>
      {formMessage && <div className={`cr-alert ${formMessage.ok ? 'cr-alert-success' : 'cr-alert-error'}`}>{formMessage.text}</div>}

      {showForm ? (
        <section className="cr-card">
          <h2 className="cr-card-title">{editingJob ? `Edit job: ${editingJob.title}` : 'Create a job'}</h2>
          <form className="cr-form" onSubmit={handleSave} noValidate>
            <div className="cr-row">
              <TextField id="job-title" label="Job title" value={form.title} error={formErrors.title} onChange={(v) => update('title', v)} maxLength={150} />
              <div className="cr-field">
                <label className="cr-label" htmlFor="job-business">
                  Business <span className="cr-required">*</span>
                </label>
                <select id="job-business" className="cr-select" value={form.business} onChange={(e) => update('business', e.target.value)} aria-invalid={Boolean(formErrors.business)}>
                  <option value="">Choose…</option>
                  {BUSINESSES.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </select>
                {formErrors.business && <span className="cr-error">{formErrors.business}</span>}
              </div>
            </div>

            <div className="cr-row">
              <TextField id="job-location" label="Location" value={form.location} error={formErrors.location} onChange={(v) => update('location', v)} maxLength={100} placeholder="e.g. Surat, Gujarat" />
              <div className="cr-field">
                <label className="cr-label" htmlFor="job-type">
                  Job type <span className="cr-required">*</span>
                </label>
                <select id="job-type" className="cr-select" value={form.job_type} onChange={(e) => update('job_type', e.target.value)}>
                  {JOB_TYPES.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="cr-row">
              <TextField id="job-experience" label="Experience" value={form.experience} error={formErrors.experience} onChange={(v) => update('experience', v)} maxLength={50} placeholder="e.g. 2–4 years or Freshers" />
              <TextField id="job-salary" label="Salary" optional value={form.salary} error={formErrors.salary} onChange={(v) => update('salary', v)} maxLength={100} placeholder="e.g. ₹3–4.5 LPA" />
            </div>

            <TextField id="job-skills" label="Key skills (comma-separated)" optional value={form.skills} error={formErrors.skills} onChange={(v) => update('skills', v)} maxLength={300} placeholder="e.g. Sales, Dealer network, MS Excel, Hindi" />

            <div className="cr-field">
              <label className="cr-label" htmlFor="job-description">
                About the role <span className="cr-required">*</span>
              </label>
              <textarea
                id="job-description"
                className="cr-textarea"
                style={{ minHeight: 140 }}
                maxLength={5000}
                value={form.description}
                onChange={(e) => update('description', e.target.value)}
                aria-invalid={Boolean(formErrors.description)}
                placeholder="2–4 lines: what this role is about. The first 2 lines show on the job card."
              />
              {formErrors.description && <span className="cr-error">{formErrors.description}</span>}
            </div>

            {/* Optional sections for the job details drawer. Open by default when editing a job that has them. */}
            <details className="cr-fieldset" open={Boolean(form.responsibilities || form.requirements || form.good_to_have || form.benefits)}>
              <summary>More details (optional) — shown as bullet points on the job page</summary>
              <p className="cr-muted" style={{ marginTop: 0 }}>
                Write ONE point per line. Empty sections are hidden on the website.
              </p>
              <div className="cr-form">
                {(
                  [
                    ['responsibilities', 'Key responsibilities', 'Visit dealers weekly\nTake orders and follow up payments'],
                    ['requirements', 'Requirements', 'Graduate in any stream\nOwn two-wheeler'],
                    ['good_to_have', 'Good to have', 'Experience in the paint industry'],
                    ['benefits', 'What we offer', 'Fixed salary + incentives\nTravel allowance'],
                  ] as const
                ).map(([field, label, example]) => (
                  <div className="cr-field" key={field}>
                    <label className="cr-label" htmlFor={`job-${field}`}>
                      {label} <span className="cr-hint">(optional)</span>
                    </label>
                    <textarea
                      id={`job-${field}`}
                      className="cr-textarea"
                      maxLength={5000}
                      value={form[field]}
                      onChange={(e) => update(field, e.target.value)}
                      aria-invalid={Boolean(formErrors[field])}
                      placeholder={example}
                    />
                    {formErrors[field] && <span className="cr-error">{formErrors[field]}</span>}
                  </div>
                ))}
              </div>
            </details>

            <div style={{ display: 'flex', gap: 8 }}>
              <button type="submit" className="cr-btn cr-btn-primary" disabled={saving}>
                {saving ? 'Saving…' : editingJob ? 'Save changes' : 'Create job'}
              </button>
              <button
                type="button"
                className="cr-btn cr-btn-outline"
                onClick={() => {
                  setShowForm(false);
                  setEditingJob(null);
                }}
              >
                Cancel
              </button>
            </div>
          </form>
        </section>
      ) : null}

      <section className="cr-card">
        <div className="cr-toolbar">
          <h2 className="cr-card-title" style={{ margin: 0, marginRight: 'auto' }}>
            All jobs ({jobs.length})
          </h2>
          {!showForm && (
            <button
              type="button"
              className="cr-btn cr-btn-primary"
              onClick={() => openForm(null)}
            >
              <Plus size={16} /> New job
            </button>
          )}
        </div>
        {loading && <p className="cr-muted">Loading…</p>}
        {!loading && jobs.length === 0 && <p className="cr-muted">No jobs yet. Click “New job” to create the first one.</p>}
        {jobs.length > 0 && (
          <div className="cr-table-wrap">
            <table className="cr-table">
              <thead>
                <tr>
                  <th>Job</th>
                  <th>Business</th>
                  <th>Location / Type</th>
                  <th>Applications</th>
                  <th>Created</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {jobs.map((job) => {
                  const count = counts[job.id] ?? { total: 0, fresh: 0 };
                  return (
                    <tr key={job.id}>
                      <td>
                        <strong>{job.title}</strong>
                        <div className="cr-muted">{job.experience}</div>
                      </td>
                      <td>{job.business}</td>
                      <td>
                        {job.location}
                        <div className="cr-muted">{job.job_type}</div>
                      </td>
                      <td>
                        {count.total === 0 ? (
                          <span className="cr-muted">None yet</span>
                        ) : (
                          <button type="button" className="cr-link-btn" onClick={() => onViewApplications(job.id)}>
                            {count.total} — view
                          </button>
                        )}
                        {count.fresh > 0 && <div className="cr-muted">{count.fresh} new</div>}
                      </td>
                      <td>
                        {formatDate(job.created_at)}
                        {job.created_by && <div className="cr-muted">by {job.created_by}</div>}
                      </td>
                      <td>
                        <span className={`cr-badge ${job.is_open ? 'cr-badge-open' : 'cr-badge-closed'}`}>{job.is_open ? 'Open' : 'Closed'}</span>
                      </td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={() => openForm(job)}>
                            Edit
                          </button>
                          <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={() => toggleOpen(job)}>
                            {job.is_open ? 'Close' : 'Reopen'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

/** A labelled text input with an error line (used in the forms above). */
function TextField(props: {
  id: string;
  label: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
  maxLength: number;
  placeholder?: string;
  type?: string;
  optional?: boolean; // true = no red "*" and an "(optional)" hint
}) {
  return (
    <div className="cr-field">
      <label className="cr-label" htmlFor={props.id}>
        {props.label} {props.optional ? <span className="cr-hint">(optional)</span> : <span className="cr-required">*</span>}
      </label>
      <input
        id={props.id}
        className="cr-input"
        type={props.type ?? 'text'}
        value={props.value}
        maxLength={props.maxLength}
        placeholder={props.placeholder}
        onChange={(e) => props.onChange(e.target.value)}
        aria-invalid={Boolean(props.error)}
      />
      {props.error && <span className="cr-error">{props.error}</span>}
    </div>
  );
}

// ===========================================================================
// TEAM TAB (main admin only)
// ===========================================================================
const EMPTY_MEMBER = { full_name: '', email: '', password: '' };
// (is_owner is kept in its own state: it is a tick box, not text)

function TeamTab({ session, onError }: { session: AdminSession; onError: (err: unknown) => string }) {
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY_MEMBER);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [makeOwner, setMakeOwner] = useState(false); // "Main admin" tick box

  useEffect(() => {
    teamList(session.token)
      .then(setMembers)
      .catch((err) => setMessage({ ok: false, text: onError(err) }))
      .finally(() => setLoading(false));
  }, [session.token, onError]);

  function update(field: keyof typeof EMPTY_MEMBER, value: string) {
    setForm((old) => ({ ...old, [field]: value }));
    setFormErrors((old) => ({ ...old, [field]: '' }));
  }

  async function handleAdd(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    const errors: Record<string, string> = {};
    if (form.full_name.trim().length < 2) errors.full_name = 'Enter the full name.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) errors.email = 'Enter a valid email.';
    if (form.password.length < 8) errors.password = 'At least 8 characters.';
    setFormErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSaving(true);
    try {
      const member = await teamAdd(session.token, { ...form, full_name: form.full_name.trim(), email: form.email.trim(), is_owner: makeOwner });
      setMembers((old) => [member, ...old]);
      setForm(EMPTY_MEMBER);
      setMakeOwner(false);
      setMessage({
        ok: true,
        text: `${member.full_name} can now log in at /admin/careers with ${member.email}${member.is_owner ? ' as a MAIN admin' : ''}. Share the password with them privately (not by email in plain text if you can avoid it).`,
      });
    } catch (err) {
      if (err instanceof ApiError) setFormErrors(err.fieldErrors);
      setMessage({ ok: false, text: onError(err) });
    } finally {
      setSaving(false);
    }
  }

  async function toggleActive(member: TeamMember) {
    const action = member.is_active ? 'Deactivate' : 'Reactivate';
    if (!window.confirm(`${action} ${member.full_name}?`)) return;
    try {
      const updated = await teamUpdate(session.token, member.id, { is_active: !member.is_active });
      setMembers((old) => old.map((m) => (m.id === updated.id ? updated : m)));
    } catch (err) {
      window.alert(onError(err));
    }
  }

  async function toggleOwner(member: TeamMember) {
    const question = member.is_owner
      ? `Remove main-admin rights from ${member.full_name}?\nThey stay an HR admin (jobs + applications), but can no longer manage the team or run the storage cleanup.`
      : `Make ${member.full_name} a MAIN admin?\nThey will be able to add/deactivate admins and run the storage cleanup, just like you.`;
    if (!window.confirm(question)) return;
    try {
      const updated = await teamUpdate(session.token, member.id, { is_owner: !member.is_owner });
      setMembers((old) => old.map((m) => (m.id === updated.id ? updated : m)));
    } catch (err) {
      window.alert(onError(err));
    }
  }

  async function newPassword(member: TeamMember) {
    const password = window.prompt(`New password for ${member.full_name} (at least 8 characters):`);
    if (password === null) return; // Cancel clicked
    if (password.length < 8) {
      window.alert('The password must be at least 8 characters.');
      return;
    }
    try {
      await teamUpdate(session.token, member.id, { password });
      window.alert(`Password changed. Share it with ${member.full_name} privately.`);
    } catch (err) {
      window.alert(onError(err));
    }
  }

  return (
    <>
      <section className="cr-card">
        <h2 className="cr-card-title">Add an HR admin</h2>
        <p className="cr-muted" style={{ marginTop: -8, marginBottom: 16 }}>
          HR admins can create and close jobs and manage applications. Main admins can also manage the team and run the storage
          cleanup.
        </p>
        <form className="cr-form" onSubmit={handleAdd} noValidate>
          {message && <div className={`cr-alert ${message.ok ? 'cr-alert-success' : 'cr-alert-error'}`}>{message.text}</div>}
          <div className="cr-row">
            <TextField id="tm-name" label="Full name" value={form.full_name} error={formErrors.full_name} onChange={(v) => update('full_name', v)} maxLength={100} />
            <TextField id="tm-email" label="Email (login)" type="email" value={form.email} error={formErrors.email} onChange={(v) => update('email', v)} maxLength={254} />
          </div>
          <div className="cr-field">
            <label className="cr-label" htmlFor="tm-pass">
              Temporary password (8+ characters) <span className="cr-required">*</span>
            </label>
            <PasswordInput
              id="tm-pass"
              autoComplete="new-password"
              maxLength={200}
              value={form.password}
              error={formErrors.password}
              onChange={(e) => update('password', e.target.value)}
            />
          </div>
          <label className="cr-checkbox">
            <input type="checkbox" checked={makeOwner} onChange={(e) => setMakeOwner(e.target.checked)} />
            <span>
              <strong>Main admin</strong> — can also manage the team and run the storage cleanup
            </span>
          </label>
          <div>
            <button type="submit" className="cr-btn cr-btn-primary" disabled={saving}>
              {saving ? 'Adding…' : 'Add admin'}
            </button>
          </div>
        </form>
      </section>

      <section className="cr-card">
        <h2 className="cr-card-title">Team ({members.length})</h2>
        {loading && <p className="cr-muted">Loading…</p>}
        {!loading && members.length === 0 && <p className="cr-muted">Only you so far. Add HR colleagues above.</p>}
        {members.length > 0 && (
          <div className="cr-table-wrap">
            <table className="cr-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Added</th>
                  <th>Status</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {members.map((m) => {
                  // Your own row: you cannot deactivate yourself or remove your own rights.
                  const isMe = m.email === session.email.trim().toLowerCase();
                  return (
                  <tr key={m.id}>
                    <td>
                      <strong>{m.full_name}</strong>
                    </td>
                    <td>{m.email}</td>
                    <td>
                      <span className={`cr-badge ${m.is_owner ? 'cr-badge-shortlisted' : 'cr-badge-new'}`}>{m.is_owner ? 'Main admin' : 'HR admin'}</span>
                    </td>
                    <td>{formatDate(m.created_at)}</td>
                    <td>
                      <span className={`cr-badge ${m.is_active ? 'cr-badge-open' : 'cr-badge-closed'}`}>{m.is_active ? 'Active' : 'Deactivated'}</span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {isMe ? (
                          <span className="cr-muted">This is you</span>
                        ) : (
                          <>
                            <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={() => toggleOwner(m)}>
                              {m.is_owner ? 'Remove main admin' : 'Make main admin'}
                            </button>
                            <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={() => toggleActive(m)}>
                              {m.is_active ? 'Deactivate' : 'Reactivate'}
                            </button>
                          </>
                        )}
                        <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={() => newPassword(m)}>
                          New password
                        </button>
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
