/**
 * StorageMeter — "Database storage: 8.3 MB of 512 MB used" on the HR dashboard.
 *
 * Everyone (HR) sees the meter. The MAIN admin also gets "Clean up old resumes":
 *   1. choose an age (3 / 6 / 12 months)
 *   2. "Check" = preview: how many resume files would go and how much space
 *      that frees (nothing is changed yet)
 *   3. "Remove N resumes" + a confirm box = really remove them
 * Only resume FILES of REJECTED applications are removed; the candidate's
 * name, contact details and status stay in the list.
 */

import { useCallback, useEffect, useState } from 'react';
import { Database, Trash2 } from 'lucide-react';
import { adminStorage, adminStorageCleanup } from '../../api/careers';
import type { AdminSession, CleanupResult, StorageInfo } from '../../api/careers';

interface Props {
  session: AdminSession;
  onError: (err: unknown) => string;
  refreshKey: number; // changes when the dashboard reloads -> reload the meter too
  onCleaned: () => void; // reload the applications list after a cleanup
}

const AGE_OPTIONS = [
  { days: 90, label: 'older than 3 months' },
  { days: 180, label: 'older than 6 months' },
  { days: 365, label: 'older than 12 months' },
];

/** 8700000 -> "8.3 MB", 536870912 -> "512 MB" (no ".0") */
export function formatBytes(bytes: number): string {
  const oneDecimal = (n: number) => n.toFixed(1).replace(/\.0$/, '');
  if (bytes >= 1024 * 1024 * 1024) return `${oneDecimal(bytes / 1024 / 1024 / 1024)} GB`;
  if (bytes >= 1024 * 1024) return `${oneDecimal(bytes / 1024 / 1024)} MB`;
  return `${Math.max(0, Math.round(bytes / 1024))} KB`;
}

export default function StorageMeter({ session, onError, refreshKey, onCleaned }: Props) {
  const [info, setInfo] = useState<StorageInfo | null>(null);
  const [error, setError] = useState('');
  const [showCleanup, setShowCleanup] = useState(false);
  const [days, setDays] = useState(180);
  const [preview, setPreview] = useState<CleanupResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState('');

  const load = useCallback(() => {
    adminStorage(session.token)
      .then((data) => {
        setInfo(data);
        setError('');
      })
      .catch((err) => setError(onError(err)));
  }, [session.token, onError]);

  useEffect(load, [load, refreshKey]);

  /** Step 2: preview (nothing is removed). */
  async function check() {
    setBusy(true);
    setDone('');
    try {
      setPreview(await adminStorageCleanup(session.token, days, true));
    } catch (err) {
      setError(onError(err));
    } finally {
      setBusy(false);
    }
  }

  /** Step 3: really remove (after a confirm box). */
  async function removeNow() {
    if (!preview || preview.resumes === 0) return;
    const ok = window.confirm(
      `Remove ${preview.resumes} resume file(s) of REJECTED candidates (${formatBytes(preview.bytes_freed)})?\n\n` +
        'The candidates stay in the list with their details and status, but their resumes can no longer be viewed or downloaded.\n' +
        'This cannot be undone.',
    );
    if (!ok) return;
    setBusy(true);
    try {
      const result = await adminStorageCleanup(session.token, days, false);
      setDone(`Removed ${result.resumes} resume file(s), freed ${formatBytes(result.bytes_freed)}.`);
      setPreview(null);
      load();
      onCleaned();
    } catch (err) {
      setError(onError(err));
    } finally {
      setBusy(false);
    }
  }

  if (error && !info) return <div className="cr-alert cr-alert-error">{error}</div>;
  if (!info) return <div className="cr-card cr-skeleton" style={{ height: 96 }} aria-label="Loading storage" />;

  const percent = Math.min(100, (info.used_bytes / info.limit_bytes) * 100);
  // Green until 70 %, amber until 90 %, red above.
  const level = percent >= 90 ? 'danger' : percent >= 70 ? 'warning' : 'ok';

  return (
    <section className="cr-card cr-storage" aria-labelledby="cr-storage-title">
      <div className="cr-storage-head">
        <div className="cr-storage-title">
          <Database size={18} aria-hidden="true" />
          <h2 id="cr-storage-title">Database storage</h2>
        </div>
        <strong className={`cr-storage-figure cr-storage-${level}`}>
          {formatBytes(info.used_bytes)} of {formatBytes(info.limit_bytes)} used ({percent < 1 ? '<1' : Math.round(percent)}%)
        </strong>
      </div>

      {/* The bar */}
      <div
        className="cr-storage-bar"
        role="meter"
        aria-label="Database storage used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(percent)}
      >
        <div className={`cr-storage-fill cr-storage-fill-${level}`} style={{ width: `${Math.max(percent, 1)}%` }} />
      </div>

      <div className="cr-storage-foot">
        <span className="cr-muted" style={{ fontSize: 13 }}>
          Resumes: {info.resumes_stored} file(s) · {formatBytes(info.resumes_bytes)} · {info.applications} application(s) in total
          {level !== 'ok' && ' — consider cleaning up old resumes.'}
        </span>
        {session.role === 'owner' && !showCleanup && (
          <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={() => setShowCleanup(true)}>
            <Trash2 size={14} aria-hidden="true" /> Clean up old resumes
          </button>
        )}
      </div>

      {done && <div className="cr-alert cr-alert-success" style={{ marginTop: 12 }}>{done}</div>}

      {/* ---- Cleanup panel (main admin only) ---- */}
      {session.role === 'owner' && showCleanup && (
        <div className="cr-cleanup">
          <p style={{ margin: '0 0 12px', fontSize: 14 }}>
            Removes only the <strong>resume files</strong> of <strong>Rejected</strong> applications. The candidates stay in the
            list with their details and status. New, Shortlisted and Hired candidates are never touched.
          </p>
          <div className="cr-toolbar" style={{ marginBottom: 0 }}>
            <label className="cr-label" htmlFor="cr-cleanup-age">
              Rejected applications
            </label>
            <select
              id="cr-cleanup-age"
              className="cr-select"
              style={{ minWidth: 200 }}
              value={days}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setPreview(null); // a new age needs a new check
              }}
            >
              {AGE_OPTIONS.map((o) => (
                <option key={o.days} value={o.days}>
                  {o.label}
                </option>
              ))}
            </select>
            <button type="button" className="cr-btn cr-btn-outline cr-btn-small" onClick={check} disabled={busy}>
              {busy && !preview ? 'Checking…' : 'Check'}
            </button>
            <button
              type="button"
              className="cr-link-btn"
              onClick={() => {
                setShowCleanup(false);
                setPreview(null);
              }}
            >
              Cancel
            </button>
          </div>

          {preview && (
            <div className="cr-cleanup-preview" role="status">
              {preview.resumes === 0 ? (
                <span>Nothing to clean up: no rejected applications {AGE_OPTIONS.find((o) => o.days === days)?.label} still have a resume.</span>
              ) : (
                <>
                  <span>
                    <strong>{preview.resumes}</strong> resume file(s) can be removed, freeing <strong>{formatBytes(preview.bytes_freed)}</strong>.
                  </span>
                  <button type="button" className="cr-btn cr-btn-danger cr-btn-small" onClick={removeNow} disabled={busy}>
                    {busy ? 'Removing…' : `Remove ${preview.resumes} resume(s)`}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
