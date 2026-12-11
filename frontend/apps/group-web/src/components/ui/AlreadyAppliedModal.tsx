/**
 * AlreadyAppliedModal — shown when the backend says this person has already
 * applied for this job (HTTP 409 / "already applied").
 *
 * UI only: the duplicate check itself happens on the backend.
 *
 * Closes with: the ✕ button, the "Close" button, the Escape key, or a click
 * on the dark background. "View Other Jobs" takes the visitor back to the
 * job list. The application form behind it keeps everything that was typed.
 */

import { useEffect, useRef } from 'react';
import { AlertCircle, X } from 'lucide-react';
import '../../pages/careers.css';

interface Props {
  onClose: () => void; // just close this popup (back to the form)
  onViewOtherJobs: () => void; // close everything and show the job list
}

export default function AlreadyAppliedModal({ onClose, onViewOtherJobs }: Props) {
  const primaryRef = useRef<HTMLButtonElement>(null);
  // Keep the latest onClose in a ref so the effect below runs only once.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    // Accessibility: move keyboard focus into the popup.
    primaryRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="cr-aa-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="cr-aa-card" role="dialog" aria-modal="true" aria-labelledby="cr-aa-title" aria-describedby="cr-aa-text">
        <button type="button" className="cr-aa-close" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>

        <div className="cr-aa-icon" aria-hidden="true">
          <AlertCircle size={28} />
        </div>
        <h2 id="cr-aa-title" className="cr-aa-title">
          You&apos;ve Already Applied
        </h2>
        <p id="cr-aa-text" className="cr-aa-text">
          We already have your application for this role. Our HR team will contact you if your profile is shortlisted.
        </p>

        <div className="cr-aa-actions">
          <button ref={primaryRef} type="button" className="cr-btn cr-btn-primary cr-btn-block" onClick={onViewOtherJobs}>
            View Other Jobs
          </button>
          <button type="button" className="cr-aa-text-btn" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
