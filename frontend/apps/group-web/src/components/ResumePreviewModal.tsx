/**
 * ResumePreviewModal — HR clicks "View" on an application and sees, in one popup:
 *   left:  candidate details, remarks, status selector, Download button
 *   right: the resume itself
 *
 * Preview by file type (everything happens in the browser; the resume is
 * never sent to any outside service):
 *   PDF   -> shown with the browser's own PDF viewer
 *   DOCX  -> converted to simple HTML with the "mammoth" library
 *   DOC   -> browsers cannot read the old Word format -> "Download to open"
 *
 * "← Previous / Next →" (or the keyboard arrow keys) move through the list
 * without closing the popup.
 */

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react';
import { APPLICATION_STATUSES, adminFetchResume, saveBlob } from '../api/careers';
import type { Application, ApplicationStatus } from '../api/careers';
import '../pages/careers.css';

interface Props {
  token: string;
  applications: Application[]; // the list HR is looking at (same order)
  index: number; // which one is open
  onIndexChange: (index: number) => void;
  onStatusChange: (application: Application, status: ApplicationStatus) => void;
  onError: (err: unknown) => string;
  onClose: () => void;
  formatDate: (iso: string | null) => string;
}

// What the right side shows.
type Preview =
  | { kind: 'loading' }
  | { kind: 'pdf'; url: string }
  | { kind: 'html'; html: string }
  | { kind: 'none'; message: string };

/** Wrap the converted DOCX in a small, readable page. */
function docxPage(body: string): string {
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    body{font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.6;color:#20252b;padding:28px 36px;margin:0}
    table{border-collapse:collapse}td,th{border:1px solid #ddd;padding:4px 8px}img{max-width:100%}
  </style></head><body>${body || '<p><em>This document has no readable text.</em></p>'}</body></html>`;
}

export default function ResumePreviewModal(props: Props) {
  const { token, applications, index, onIndexChange, onStatusChange, onError, onClose, formatDate } = props;
  const application = applications[index];
  const [preview, setPreview] = useState<Preview>({ kind: 'loading' });
  const [blob, setBlob] = useState<Blob | null>(null); // kept for "Download"

  // Keep the latest callbacks in refs so the keyboard effect runs only once.
  const latest = useRef({ onClose, onIndexChange, index, count: applications.length });
  latest.current = { onClose, onIndexChange, index, count: applications.length };

  // Only the id and file name matter for loading. (Changing the STATUS gives
  // us a new application object; we do not want to download the file again.)
  const applicationId = application?.id;
  const fileName = application?.resume_filename ?? '';
  // Set when the storage cleanup removed this resume file.
  const removedAt = application?.resume_removed_at ?? null;

  // ---- Load + prepare the resume whenever another application is shown ----
  useEffect(() => {
    if (applicationId === undefined) return;
    let active = true; // ignore results if HR already moved to another one
    let objectUrl = '';
    setBlob(null);
    if (removedAt) {
      // Nothing to download: show why instead.
      setPreview({ kind: 'none', message: `This resume was removed during storage cleanup on ${formatDate(removedAt)}. The candidate's details are kept.` });
      return;
    }
    setPreview({ kind: 'loading' });

    (async () => {
      try {
        const file = await adminFetchResume(token, applicationId);
        if (!active) return;
        setBlob(file);
        const name = fileName.toLowerCase();

        if (name.endsWith('.pdf')) {
          // Make sure the browser knows it is a PDF, then give it a local URL.
          objectUrl = URL.createObjectURL(new Blob([file], { type: 'application/pdf' }));
          setPreview({ kind: 'pdf', url: objectUrl });
        } else if (name.endsWith('.docx')) {
          // Load mammoth only now (keeps the normal website small and fast).
          const { convertToHtml } = await import('mammoth');
          const result = await convertToHtml({ arrayBuffer: await file.arrayBuffer() });
          if (active) setPreview({ kind: 'html', html: docxPage(result.value) });
        } else {
          setPreview({ kind: 'none', message: 'Preview is not available for old .DOC files. Please download to open it in Word.' });
        }
      } catch (err) {
        if (active) setPreview({ kind: 'none', message: onError(err) });
      }
    })();

    // Cleanup: runs when HR moves on or closes -> free the memory.
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [applicationId, fileName, removedAt, token, onError, formatDate]);

  // ---- Popup behaviour: no page scroll behind, Escape + arrow keys ----
  useEffect(() => {
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      const { onClose: close, onIndexChange: go, index: i, count } = latest.current;
      // Do not steal arrow keys while HR is using the status dropdown.
      if ((e.target as HTMLElement).tagName === 'SELECT') return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft' && i > 0) go(i - 1);
      if (e.key === 'ArrowRight' && i < count - 1) go(i + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  if (!application) return null;

  return (
    <div className="cr-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cr-modal cr-modal-wide" role="dialog" aria-modal="true" aria-labelledby="cr-preview-title">
        {/* ---- Top bar: counter, previous/next, close ---- */}
        <div className="cr-preview-top">
          <span className="cr-muted">
            Application {index + 1} of {applications.length}
          </span>
          <div className="cr-preview-nav">
            <button type="button" className="cr-btn cr-btn-outline cr-btn-small" disabled={index === 0} onClick={() => onIndexChange(index - 1)}>
              <ChevronLeft size={14} /> Previous
            </button>
            <button
              type="button"
              className="cr-btn cr-btn-outline cr-btn-small"
              disabled={index === applications.length - 1}
              onClick={() => onIndexChange(index + 1)}
            >
              Next <ChevronRight size={14} />
            </button>
            <button type="button" className="cr-modal-close cr-modal-close-inline" onClick={onClose} aria-label="Close">
              <X size={20} />
            </button>
          </div>
        </div>

        <div className="cr-preview-layout">
          {/* ---- Left: candidate details + actions ---- */}
          <aside className="cr-preview-side">
            <h2 id="cr-preview-title" className="cr-modal-title" style={{ fontSize: 22 }}>
              {application.full_name}
            </h2>
            <p className="cr-modal-eyebrow" style={{ marginBottom: 14 }}>
              {application.job_title} · {application.business}
            </p>

            <dl className="cr-details">
              <dt>Email</dt>
              <dd>
                <a href={`mailto:${application.email}`}>{application.email}</a>
              </dd>
              <dt>Mobile</dt>
              <dd>
                <a href={`tel:+91${application.mobile}`}>+91 {application.mobile}</a>
              </dd>
              <dt>Received</dt>
              <dd>{formatDate(application.created_at)}</dd>
              <dt>Remarks</dt>
              <dd style={{ whiteSpace: 'pre-line' }}>{application.remarks || '—'}</dd>
            </dl>

            <label className="cr-label" htmlFor="cr-preview-status">
              Status
            </label>
            <select
              id="cr-preview-status"
              className={`cr-select cr-status-select cr-status-${application.status.toLowerCase()}`}
              value={application.status}
              onChange={(e) => onStatusChange(application, e.target.value as ApplicationStatus)}
            >
              {APPLICATION_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            {application.status_updated_by && (
              <p className="cr-muted" style={{ margin: '6px 0 0' }}>
                Changed by {application.status_updated_by}, {formatDate(application.status_updated_at)}
              </p>
            )}

            <button
              type="button"
              className="cr-btn cr-btn-primary"
              style={{ marginTop: 20, width: '100%' }}
              disabled={!blob}
              onClick={() => blob && saveBlob(blob, application.resume_filename)}
            >
              <Download size={16} /> Download resume
            </button>
            <p className="cr-muted" style={{ textAlign: 'center', margin: '6px 0 0', wordBreak: 'break-all' }}>
              {application.resume_filename}
            </p>
          </aside>

          {/* ---- Right: the resume ---- */}
          <section className="cr-preview-frame-wrap" aria-label="Resume preview">
            {preview.kind === 'loading' && <p className="cr-preview-message">Loading resume…</p>}
            {preview.kind === 'none' && <p className="cr-preview-message">{preview.message}</p>}
            {preview.kind === 'pdf' && <iframe className="cr-preview-frame" src={preview.url} title={`Resume of ${application.full_name}`} />}
            {preview.kind === 'html' && (
              // sandbox="" = the document can show text/images but can NOT run
              // any script or open links inside our admin page (safety).
              <iframe className="cr-preview-frame" sandbox="" srcDoc={preview.html} title={`Resume of ${application.full_name}`} />
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
