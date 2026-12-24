/**
 * DeleteApplicationModal — "Delete [name]'s application? This cannot be undone."
 *
 * Reuses the popup look of AlreadyAppliedModal. The parent runs the delete
 * request; while it runs (`busy`) both buttons are disabled so it cannot be
 * sent twice. Closes with Cancel, the ✕ button, Escape or a click outside
 * (not while busy).
 */

import { useEffect, useRef } from 'react';
import { Trash2, X } from 'lucide-react';
import '../../pages/careers.css';

interface Props {
  candidateName: string;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function DeleteApplicationModal({ candidateName, busy, onCancel, onConfirm }: Props) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const stateRef = useRef({ busy, onCancel });
  stateRef.current = { busy, onCancel };

  useEffect(() => {
    cancelRef.current?.focus(); // safe default: Cancel, not Delete
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !stateRef.current.busy) stateRef.current.onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="cr-aa-backdrop" onMouseDown={(e) => e.target === e.currentTarget && !busy && onCancel()}>
      <div className="cr-aa-card" role="alertdialog" aria-modal="true" aria-labelledby="cr-del-title" aria-describedby="cr-del-text">
        <button type="button" className="cr-aa-close" onClick={onCancel} disabled={busy} aria-label="Close">
          <X size={18} />
        </button>
        <div className="cr-aa-icon" aria-hidden="true">
          <Trash2 size={28} />
        </div>
        <h2 id="cr-del-title" className="cr-aa-title">
          Delete application?
        </h2>
        <p id="cr-del-text" className="cr-aa-text">
          Delete {candidateName}&apos;s application? This cannot be undone.
        </p>
        <div className="cr-aa-actions">
          <button type="button" className="cr-btn cr-btn-danger cr-btn-block" onClick={onConfirm} disabled={busy}>
            {busy ? 'Deleting…' : 'Delete'}
          </button>
          <button ref={cancelRef} type="button" className="cr-aa-text-btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
