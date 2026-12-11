/**
 * ApplyJobModal — the "Apply Now" popup on the Careers page.
 *
 * Shows the chosen job's details + the application form:
 *   Full Name, Mobile, Email, Position Applied (dropdown), Resume, Remarks
 *
 * Validation happens TWICE:
 *   1. here in the browser  -> instant feedback while typing/submitting
 *   2. on the backend        -> the real protection (schemas.py + routes.py)
 * If the backend still finds a problem, its message is shown under the field.
 */

import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { X } from 'lucide-react';
import { ApiError, submitApplication } from '../api/careers';
import type { Job } from '../api/careers';
import '../pages/careers.css';

const MAX_RESUME_MB = 5; // must match MAX_RESUME_MB on the backend
const ALLOWED_EXTENSIONS = ['.pdf', '.doc', '.docx'];

interface Props {
  jobs: Job[]; // all open jobs (for the "Position Applied" dropdown)
  initialJobId: number; // the job whose "Apply Now" was clicked
  onClose: () => void;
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

/** Browser-side checks. Returns an object with one message per bad field. */
function validate(values: FormValues, resume: File | null): Errors {
  const errors: Errors = {};
  const name = values.full_name.trim();

  if (name.length < 2) errors.full_name = 'Please enter your full name.';
  else if (!/^[A-Za-z][A-Za-z .'-]*$/.test(name))
    errors.full_name = 'Name can contain only letters, spaces, dots and hyphens.';

  // Indian mobile: 10 digits starting with 6, 7, 8 or 9.
  if (!/^[6-9]\d{9}$/.test(cleanMobile(values.mobile)))
    errors.mobile = 'Enter a valid 10-digit Indian mobile number.';

  // Simple email shape check (the backend does the strict check).
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
    errors.email = 'Enter a valid email address.';

  if (!values.job_id) errors.job_id = 'Please choose a position.';

  if (!resume) {
    errors.resume = 'Please attach your resume.';
  } else {
    const extension = resume.name.slice(resume.name.lastIndexOf('.')).toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(extension)) errors.resume = 'Resume must be a PDF, DOC or DOCX file.';
    else if (resume.size > MAX_RESUME_MB * 1024 * 1024) errors.resume = `Resume must be ${MAX_RESUME_MB} MB or smaller.`;
    else if (resume.size === 0) errors.resume = 'The resume file is empty.';
  }

  if (values.remarks.length > 1000) errors.remarks = 'Remarks can be at most 1000 characters.';
  return errors;
}

export default function ApplyJobModal({ jobs, initialJobId, onClose }: Props) {
  const [values, setValues] = useState<FormValues>({
    full_name: '',
    mobile: '',
    email: '',
    job_id: String(initialJobId),
    remarks: '',
  });
  const [resume, setResume] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [formMessage, setFormMessage] = useState(''); // error shown above the form
  const [sending, setSending] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const firstInputRef = useRef<HTMLInputElement>(null);
  // Keep the latest onClose in a ref, so the "on open" effect below runs only
  // ONCE (and does not re-focus the first field every time the page re-renders).
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // The job currently chosen in the dropdown (its details are shown on top).
  const selectedJob = jobs.find((job) => String(job.id) === values.job_id);

  // When the popup opens: focus the first field, stop the page behind from
  // scrolling, and let the Escape key close the popup.
  useEffect(() => {
    firstInputRef.current?.focus();
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    // Cleanup runs when the popup closes: undo both changes.
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, []); // [] = run once when the popup opens

  /** Update one text field and clear its old error. */
  function update(field: keyof FormValues, value: string) {
    setValues((old) => ({ ...old, [field]: value }));
    setErrors((old) => ({ ...old, [field]: undefined }));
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
      // 3. Backend said no: show its messages (under fields + on top).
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

        <p className="cr-modal-eyebrow">Apply now</p>
        <h2 id="cr-apply-title" className="cr-modal-title">
          {selectedJob ? selectedJob.title : 'Job application'}
        </h2>

        {selectedJob && (
          <>
            <div className="cr-job-meta">
              <span>{selectedJob.business}</span>
              <span>{selectedJob.location}</span>
              <span>{selectedJob.job_type}</span>
              <span>Experience: {selectedJob.experience}</span>
            </div>
            <div className="cr-job-description">{selectedJob.description}</div>
          </>
        )}

        {successMessage ? (
          // ---- After a successful application ----
          <div className="cr-form">
            <div className="cr-alert cr-alert-success" role="status">
              {successMessage}
            </div>
            <button type="button" className="cr-btn cr-btn-primary" onClick={onClose}>
              Close
            </button>
          </div>
        ) : (
          // ---- The form ----
          // noValidate = use OUR messages instead of the browser's default bubbles.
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

            <div className="cr-field">
              <label className="cr-label" htmlFor="cr-resume">
                Resume <span className="cr-required">*</span>
              </label>
              <input
                id="cr-resume"
                className="cr-input"
                type="file"
                // accept = the file picker shows only these types (a hint;
                // the real checks are in validate() and on the backend).
                accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                onChange={(e) => {
                  setResume(e.target.files?.[0] ?? null);
                  setErrors((old) => ({ ...old, resume: undefined }));
                }}
                aria-invalid={Boolean(errors.resume)}
              />
              <span className="cr-hint">PDF, DOC or DOCX, max {MAX_RESUME_MB} MB</span>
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
                value={values.remarks}
                onChange={(e) => update('remarks', e.target.value)}
                aria-invalid={Boolean(errors.remarks)}
              />
              {errors.remarks && <span className="cr-error">{errors.remarks}</span>}
            </div>

            <button type="submit" className="cr-btn cr-btn-primary" disabled={sending}>
              {sending ? 'Sending… (first try can take up to a minute)' : 'Submit Application'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
