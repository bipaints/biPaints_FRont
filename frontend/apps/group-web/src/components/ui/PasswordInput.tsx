/**
 * PasswordInput — a password box with an eye button to show/hide the text.
 *
 * Use it exactly like a normal <input>:
 *   <PasswordInput id="pass" value={pw} onChange={(e) => setPw(e.target.value)} />
 *
 * - Eye-off icon = text hidden, Eye icon = text visible.
 * - The button is type="button", so it never submits the form.
 * - onMouseDown preventDefault keeps the cursor inside the input.
 * - Each PasswordInput has its own show/hide state (fields toggle independently).
 * - Browsers' own reveal icon (Edge) is hidden in careers.css (::-ms-reveal),
 *   so there are never two eye icons.
 */

import { forwardRef, useState } from 'react';
import type { InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

// Every normal <input> prop is allowed, except "type" (we control it).
// error = text shown under the box in red (and the box gets a red border).
interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  error?: string;
}

// forwardRef = a parent can still pass ref={...} to reach the <input> itself.
const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { error, className = '', ...inputProps },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const errorId = error && inputProps.id ? `${inputProps.id}-error` : undefined;

  return (
    <>
      <div className="cr-password">
        <input
          ref={ref}
          {...inputProps}
          type={visible ? 'text' : 'password'}
          className={`cr-input cr-password-input ${className}`}
          aria-invalid={error ? true : inputProps['aria-invalid']}
          aria-describedby={errorId ?? inputProps['aria-describedby']}
        />
        <button
          type="button" // never submits the form
          className="cr-password-toggle"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          // preventDefault on mouse down = the input keeps focus and the cursor.
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <Eye size={18} aria-hidden="true" /> : <EyeOff size={18} aria-hidden="true" />}
        </button>
      </div>
      {error && (
        <span id={errorId} className="cr-error">
          {error}
        </span>
      )}
    </>
  );
});

export default PasswordInput;
