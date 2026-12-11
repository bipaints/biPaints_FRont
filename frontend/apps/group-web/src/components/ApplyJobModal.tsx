/**
 * ApplyJobModal — the "Apply Now" popup on the Careers page.
 *
 * Fields: Full Name, Mobile, Email, Position Applied (dropdown), Resume
 * (drag & drop or click), Remarks.
 *
 * Validation happens TWICE:
 *   1. here in the browser  -> instant feedback
 *   2. on the backend        -> the real protection (schemas.py + routes.py)
 * If the backend still finds a problem, its message is shown under the field.
 */

import { useEffect, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import { Briefcase, CheckCircle2, FileText, MapPin, UploadCloud, X } from 'lucide-react';
import { ApiError, submitApplication } from '../api/careers';
import type { Job } from '../api/careers';
import { businessClass } from './careers/jobUtils';
import AlreadyAppliedModal from './ui/AlreadyAppliedModal';
import '../pages/careers.css';

const MAX_RESUME_MB = 5; // must match MAX_RESUME_MB on the backend
const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx'];

interface Props {
  jobs: Job[]; // all open jobs (for the "Position Applied" dropdown)
  initialJobId: number; // the job whose "Apply Now" was clicked
  onClose: () => void;
  // "View Other Jobs" in the already-applied popup (default: just close).
  onBackToJobs?: () => void;
}

// The text fields of the form (the file is kept separately).
interface FormValues {
  full_name: string;
  mobile: string;
  email: string;
  job_id: string; // <select> values are always text
  remarks: string;
}

type Errors = Partial<Record<keyof FormValues | 'resume', string>>;

/** Same cleaning as the backend: "+91 98765-43210" -> "9876543210". */
function cleanMobile(value: string): string {
  let digits = value.replace(/[\s-]/g, '');
  if (digits.startsWith('+91')) digits = digits.slice(3);
  else if (digits.startsWith('0') && digits.length === 11) digits = digits.slice(1);
  return digits;
}

/** 1536000 -> "1.5 MB" */
function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** Problem with this file, or '' if it is fine. */
function resumeProblem(file: File): string {
  const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(extension)) return 'Resume must be a PDF, DOC or DOCX file.';
  if (file.size > MAX_RESUME_MB * 1024 * 1024) return `Resume must be ${MAX_RESUME_MB} MB or smaller.`;
  if (file.size === 0) return 'The resume file is empty.';
  return '';
}

/** Browser-side checks. Returns an object with one message per bad field. */
function validate(values: FormValues, resume: File | null): Errors {
  const errors: Errors = {};
  const name = values.full_name.trim();

  if (name.length < 2) errors.full_name = 'Please enter your full name.';
  else if (!/^[A-Za-z][A-Za-z .'-]*$/.test(name)) errors.full_name = 'Name can contain only letters, spaces, dots and hyphens.';

  // Indian mobile: 10 digits starting with 6, 7, 8 or 9.
  if (!/^[6-9]\d{9}$/.test(cleanMobile(values.mobile))) errors.mobile = 'Enter a valid 10-digit Indian mobile number.';

  // Simple email shape check (the backend does the strict check).
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) errors.email = 'Enter a valid email address.';

  if (!values.job_id) errors.job_id = 'Please choose a position.';

  if (!resume) errors.resume = 'Please attach your resume.';
  else if (resumeProblem(resume)) errors.resume = resumeProblem(resume);

  if (values.remarks.length > 1000) errors.remarks = 'Remarks can be at most 1000 characters.';
  return errors;
}

export default function ApplyJobModal({ jobs, initialJobId, onClose, onBackToJobs }: Props) {
  const [values, setValues] = useState<FormValues>({
    full_name: '',
    mobile: '',
    email: '',
    job_id: String(initialJobId),
    remarks: '',
  });
  const [resume, setResume] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [formMessage, setFormMessage] = useState(''); // error shown above the form
  const [sending, setSending] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [alreadyApplied, setAlreadyApplied] = useState(false); // the "already applied" popup
  const alreadyAppliedRef = useRef(false); // same value, readable inside the Escape handler
  alreadyAppliedRef.current = alreadyApplied;
  const firstInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Keep the latest onClose in a ref, so the "on open" effect runs only ONCE.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // The job currently chosen in the dropdown (shown in the header).
  const selectedJob = jobs.find((job) => String(job.id) === values.job_id);

  // When the popup opens: focus the first field, stop the page behind from
  // scrolling, and let the Escape key close the popup.
  useEffect(() => {
    firstInputRef.current?.focus();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      // While the "already applied" popup is open, Escape belongs to it.
      if (e.key === 'Escape' && !alreadyAppliedRef.current) onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, []); // [] = run once when the popup opens

  /** Update one text field and clear its old error. */
  function update(field: keyof FormValues, value: string) {
    setValues((old) => ({ ...old, [field]: value }));
    setErrors((old) => ({ ...old, [field]: undefined }));
    setFormMessage(''); // the visitor is fixing things: hide the red banner
  }

  /** A file was chosen (click) or dropped: check it at once. */
  function chooseFile(file: File | undefined) {
    if (!file) return;
    setFormMessage('');
    setResume(file);
    setErrors((old) => ({ ...old, resume: resumeProblem(file) || undefined }));
  }

  function removeFile() {
    setResume(null);
    if (fileInputRef.current) fileInputRef.current.value = ''; // allow choosing the same file again
  }

  // ---- Drag & drop ----
  function onDragOver(e: DragEvent) {
    e.preventDefault(); // needed, otherwise the browser opens the file
    setDragging(true);
  }
  function onDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    chooseFile(e.dataTransfer.files[0]);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault(); // stop the browser from reloading the page
    setFormMessage('');

    // 1. Browser checks first.
    const found = validate(values, resume);
    setErrors(found);
    if (Object.keys(found).length > 0 || !resume) {
      setFormMessage('Please correct the highlighted fields.');
      return;
    }

    // 2. Send to the backend.
    setSending(true);
    try {
      const message = await submitApplication({
        full_name: values.full_name.trim(),
        mobile: cleanMobile(values.mobile),
        email: values.email.trim(),
        job_id: Number(values.job_id),
        remarks: values.remarks.trim(),
        resume,
      });
      setSuccessMessage(message);
    } catch (err) {
      // 3a. Backend says this person already applied for this job (409):
      //     show the friendly popup. The form keeps everything typed.
      if (err instanceof ApiError && (err.status === 409 || /already applied/i.test(err.message))) {
        setAlreadyApplied(true);
        return;
      }
      // 3b. Any other problem: show its messages (under fields + on top).
      if (err instanceof ApiError) {
        setErrors(err.fieldErrors as Errors);
        setFormMessage(err.message);
      } else {
        setFormMessage('Something went wrong. Please try again.');
      }
    } finally {
      setSending(false);
    }
  }

  return (
    // Clicking the dark background (but not the white box) closes the popup.
    <div className="cr-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cr-modal" role="dialog" aria-modal="true" aria-labelledby="cr-apply-title">
        <button type="button" className="cr-modal-close" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>

        {successMessage ? (
          // ---- Success screen ----
          <div className="cr-success" role="status">
            <div className="cr-success-icon">
              <CheckCircle2 size={40} aria-hidden="true" />
            </div>
            <h3 id="cr-apply-title">Application submitted!</h3>
            <p>{successMessage}</p>
            <button type="button" className="cr-btn cr-btn-primary" onClick={onClose}>
              Back to jobs
            </button>
          </div>
        ) : (
          <>
            {/* ---- Compact job header ---- */}
            <div className="cr-modal-head">
              <p className="cr-modal-eyebrow">Apply for</p>
              <h2 id="cr-apply-title" className="cr-modal-title">
                {selectedJob ? selectedJob.title : 'Job application'}
              </h2>
              {selectedJob && (
                <div className="cr-meta">
                  <span className={businessClass(selectedJob.business)}>{selectedJob.business}</span>
                  <span className="cr-exp-pill">
                    <Briefcase size={16} aria-hidden="true" />
                    {selectedJob.experience}
                  </span>
                  <span className="cr-meta-item">
                    <MapPin size={16} aria-hidden="true" />
                    {selectedJob.location}
                  </span>
                </div>
              )}
            </div>

            {/* noValidate = use OUR messages instead of the browser's bubbles. */}
            <form className="cr-form" onSubmit={handleSubmit} noValidate>
              {formMessage && (
                <div className="cr-alert cr-alert-error" role="alert">
                  {formMessage}
                </div>
              )}

              <div className="cr-field">
                <label className="cr-label" htmlFor="cr-name">
                  Full Name <span className="cr-required">*</span>
                </label>
                <input
                  ref={firstInputRef}
                  id="cr-name"
                  className="cr-input"
                  autoComplete="name"
                  maxLength={100}
                  placeholder="e.g. Aman Sharma"
                  value={values.full_name}
                  onChange={(e) => update('full_name', e.target.value)}
                  aria-invalid={Boolean(errors.full_name)}
                />
                {errors.full_name && <span className="cr-error">{errors.full_name}</span>}
              </div>

              <div className="cr-row">
                <div className="cr-field">
                  <label className="cr-label" htmlFor="cr-mobile">
                    Mobile Number <span className="cr-required">*</span>
                  </label>
                  <input
                    id="cr-mobile"
                    className="cr-input"
                    type="tel"
                    inputMode="numeric" // number keypad on phones
                    autoComplete="tel-national"
                    placeholder="10-digit mobile"
                    maxLength={15}
                    value={values.mobile}
                    onChange={(e) => update('mobile', e.target.value)}
                    aria-invalid={Boolean(errors.mobile)}
                  />
                  {errors.mobile && <span className="cr-error">{errors.mobile}</span>}
                </div>

                <div className="cr-field">
                  <label className="cr-label" htmlFor="cr-email">
                    Email ID <span className="cr-required">*</span>
                  </label>
                  <input
                    id="cr-email"
                    className="cr-input"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    placeholder="you@example.com"
                    value={values.email}
                    onChange={(e) => update('email', e.target.value)}
                    aria-invalid={Boolean(errors.email)}
                  />
                  {errors.email && <span className="cr-error">{errors.email}</span>}
                </div>
              </div>

              <div className="cr-field">
                <label className="cr-label" htmlFor="cr-job">
                  Position Applied <span className="cr-required">*</span>
                </label>
                <select
                  id="cr-job"
                  className="cr-select"
                  value={values.job_id}
                  onChange={(e) => update('job_id', e.target.value)}
                  aria-invalid={Boolean(errors.job_id)}
                >
                  <option value="">Choose a position</option>
                  {jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} — {job.business}, {job.location}
                    </option>
                  ))}
                </select>
                {errors.job_id && <span className="cr-error">{errors.job_id}</span>}
              </div>

              {/* ---- Resume: drag & drop box, or the chosen file ---- */}
              <div className="cr-field">
                <span className="cr-label" id="cr-resume-label">
                  Resume <span className="cr-required">*</span>
                </span>
                {resume && !errors.resume ? (
                  <div className="cr-file-chip">
                    <div className="cr-file-chip-icon">
                      <FileText size={20} aria-hidden="true" />
                    </div>
                    <div className="cr-file-chip-name">
                      <strong>{resume.name}</strong>
                      <span>{formatSize(resume.size)}</span>
                    </div>
                    <button type="button" className="cr-link-btn" onClick={removeFile}>
                      Remove
                    </button>
                  </div>
                ) : (
                  // <label> = clicking anywhere in the box opens the file picker.
                  <label
                    className={`cr-dropzone ${dragging ? 'cr-dropzone-active' : ''}`}
                    data-invalid={Boolean(errors.resume)}
                    onDragOver={onDragOver}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                  >
                    <UploadCloud size={30} className="cr-dropzone-icon" aria-hidden="true" />
                    <strong>Drag & drop your resume here</strong>
                    <span>
                      or <u>browse files</u> · PDF, DOC or DOCX · max {MAX_RESUME_MB} MB
                    </span>
                    <input
                      ref={fileInputRef}
                      id="cr-resume"
                      className="cr-visually-hidden"
                      type="file"
                      aria-labelledby="cr-resume-label"
                      accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                      onChange={(e) => chooseFile(e.target.files?.[0])}
                    />
                  </label>
                )}
                {errors.resume && <span className="cr-error">{errors.resume}</span>}
              </div>

              <div className="cr-field">
                <label className="cr-label" htmlFor="cr-remarks">
                  Remarks <span className="cr-hint">(optional)</span>
                </label>
                <textarea
                  id="cr-remarks"
                  className="cr-textarea"
                  maxLength={1000}
                  placeholder="Notice period, current location, anything you want HR to know"
                  value={values.remarks}
                  onChange={(e) => update('remarks', e.target.value)}
                  aria-invalid={Boolean(errors.remarks)}
                />
                {errors.remarks && <span className="cr-error">{errors.remarks}</span>}
              </div>

              <button type="submit" className="cr-btn cr-btn-primary cr-btn-block" disabled={sending}>
                {sending ? (
                  <>
                    <span className="cr-spinner" aria-hidden="true" /> Submitting… (first try can take up to a minute)
                  </>
                ) : (
                  'Submit Application'
                )}
              </button>
            </form>
          </>
        )}
      </div>

      {alreadyApplied && (
        <AlreadyAppliedModal onClose={() => setAlreadyApplied(false)} onViewOtherJobs={onBackToJobs ?? onClose} />
      )}
    </div>
  );
}
