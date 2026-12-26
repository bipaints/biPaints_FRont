/**
 * ColourEnquiryForm — "send us your colour", shown only when we have no
 * suitable match (or when the customer asks for it).
 *
 * Filled in automatically (and shown): colour swatch, HEX, what was searched,
 * room, surface, finish, pack size. The customer adds name, phone, city and
 * optionally quantity/area, email and a message.
 *
 * - One submission id per form: a double click or a retry after a timeout
 *   never creates two enquiries (the server returns the first one).
 * - If sending fails, everything typed stays in the form.
 * - No promises: we do not say we can make it, nor a price or reply time.
 */

import { useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Send } from 'lucide-react';
import { ColourApiError, sendColourEnquiry, type MatchType } from '../../../api/colour';
import NoTranslate from '../../../i18n/NoTranslate';
import type { Scene } from './AnimatedRoom';
import type { Finish } from './shades';

interface Props {
  hex: string;
  searchText: string | null;
  room: Scene;
  surface: 'interior' | 'exterior' | null;
  finish: Finish | null;
  pack: number | null;
  matchType: MatchType | null;
  onDone: () => void;
}

type Field = 'name' | 'phone' | 'city' | 'quantity' | 'email' | 'message';
type Errors = Partial<Record<Field, string>>;
const PHONE_RE = /^(?:\+91)?([6-9]\d{9})$/;
const CITY_RE = /^[A-Za-z .'-]{2,60}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ROOM_LABEL: Record<Scene, string> = { living: 'Living room', bedroom: 'Bedroom', exterior: 'Exterior' };

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

function validate(v: Record<Field, string>): Errors {
  const e: Errors = {};
  if (v.name.trim().length < 2) e.name = 'Please enter your name.';
  if (!PHONE_RE.test(v.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a valid 10-digit Indian mobile number.';
  if (!CITY_RE.test(v.city.trim())) e.city = 'Enter your city or town.';
  if (v.email.trim() && !EMAIL_RE.test(v.email.trim())) e.email = 'Enter a valid email, or leave it empty.';
  if (v.quantity.length > 100) e.quantity = 'Please keep this short.';
  if (v.message.length > 1000) e.message = 'Please keep the message under 1000 characters.';
  return e;
}

export default function ColourEnquiryForm({ hex, searchText, room, surface, finish, pack, matchType, onDone }: Props) {
  const [values, setValues] = useState<Record<Field, string>>({ name: '', phone: '', city: '', quantity: '', email: '', message: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [problem, setProblem] = useState('');
  const [reference, setReference] = useState('');
  const submissionId = useRef(newId());
  const honeypot = useRef<HTMLInputElement>(null);

  const set = (f: Field) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [f]: e.target.value }));
    setErrors((er) => ({ ...er, [f]: undefined }));
  };
  const aria = (f: Field) => ({
    id: `ce-${f}`,
    'aria-invalid': errors[f] ? true : undefined,
    'aria-describedby': errors[f] ? `ce-${f}-err` : undefined,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (state === 'sending') return; // no double submit
    const found = validate(values);
    setErrors(found);
    const first = (Object.keys(found) as Field[])[0];
    if (first) {
      document.getElementById(`ce-${first}`)?.focus();
      return;
    }
    setState('sending');
    setProblem('');
    try {
      const res = await sendColourEnquiry({
        submission_id: submissionId.current,
        hex,
        search_text: searchText ?? undefined,
        room,
        surface: surface ?? undefined,
        finish: finish ?? undefined,
        pack_litres: pack ?? undefined,
        match_type: matchType ?? undefined,
        name: values.name.trim(),
        phone: values.phone,
        city: values.city.trim(),
        email: values.email.trim() || undefined,
        quantity: values.quantity.trim() || undefined,
        message: values.message.trim() || undefined,
        website: honeypot.current?.value ?? '',
      });
      setReference(res.reference);
      setState('done');
    } catch (err) {
      // Keep everything typed and the same submission id, so "send again" is safe.
      setState('error');
      if (err instanceof ColourApiError) {
        setProblem(err.message);
        setErrors(err.fieldErrors as Errors);
      } else {
        setProblem('Something went wrong. Please try again.');
      }
    }
  }

  if (state === 'done') {
    return (
      <div className="ce-success" role="status">
        <CheckCircle2 size={34} aria-hidden="true" />
        <h3>Thank you, your colour enquiry is sent</h3>
        <p>Your enquiry number is <strong>{reference}</strong>. Please keep it for your reference.</p>
        <button type="button" className="ps-btn ps-btn-primary" onClick={onDone}>Continue exploring shades</button>
      </div>
    );
  }

  return (
    <form className="ce-form" onSubmit={submit} noValidate aria-labelledby="ce-title">
      <h3 id="ce-title">Send us your colour</h3>
      <div className="ce-colour">
        <span className="ce-swatch" style={{ backgroundColor: hex }} aria-hidden="true" />
        <dl>
          <div><dt>Colour</dt><dd><NoTranslate>{hex}</NoTranslate></dd></div>
          {searchText && <div><dt>Searched</dt><dd><NoTranslate>{searchText}</NoTranslate></dd></div>}
          <div><dt>Room</dt><dd>{ROOM_LABEL[room]}</dd></div>
          <div><dt>Surface</dt><dd>{surface === 'interior' ? 'Interior' : surface === 'exterior' ? 'Exterior' : 'Any'}</dd></div>
          <div><dt>Finish</dt><dd>{finish ?? 'Any'}</dd></div>
          <div><dt>Pack size</dt><dd>{pack ? `${pack} L` : 'Any'}</dd></div>
        </dl>
      </div>

      <div className="ce-grid">
        <div className="ps-field">
          <label htmlFor="ce-name">Name *</label>
          <input {...aria('name')} autoComplete="name" value={values.name} onChange={set('name')} maxLength={100} required />
          {errors.name && <span id="ce-name-err" className="ps-err" role="alert">{errors.name}</span>}
        </div>
        <div className="ps-field">
          <label htmlFor="ce-phone">Mobile number *</label>
          <input {...aria('phone')} type="tel" inputMode="tel" autoComplete="tel" value={values.phone} onChange={set('phone')}
            maxLength={16} placeholder="98765 43210" required />
          {errors.phone && <span id="ce-phone-err" className="ps-err" role="alert">{errors.phone}</span>}
        </div>
        <div className="ps-field">
          <label htmlFor="ce-city">City *</label>
          <input {...aria('city')} autoComplete="address-level2" value={values.city} onChange={set('city')} maxLength={60} required />
          {errors.city && <span id="ce-city-err" className="ps-err" role="alert">{errors.city}</span>}
        </div>
        <div className="ps-field">
          <label htmlFor="ce-quantity">Quantity or wall area <em>(optional)</em></label>
          <input {...aria('quantity')} value={values.quantity} onChange={set('quantity')} maxLength={100} placeholder="e.g. 40 litres or 900 sq ft" />
          {errors.quantity && <span id="ce-quantity-err" className="ps-err" role="alert">{errors.quantity}</span>}
        </div>
        <div className="ps-field ce-span">
          <label htmlFor="ce-email">Email <em>(optional)</em></label>
          <input {...aria('email')} type="email" autoComplete="email" value={values.email} onChange={set('email')} maxLength={254} />
          {errors.email && <span id="ce-email-err" className="ps-err" role="alert">{errors.email}</span>}
        </div>
        <div className="ps-field ce-span">
          <label htmlFor="ce-message">Message <em>(optional)</em></label>
          <textarea {...aria('message')} value={values.message} onChange={set('message')} maxLength={1000} rows={3} />
          {errors.message && <span id="ce-message-err" className="ps-err" role="alert">{errors.message}</span>}
        </div>
      </div>

      <div className="ps-honeypot" aria-hidden="true">
        <label htmlFor="ce-website">Website</label>
        <input ref={honeypot} id="ce-website" tabIndex={-1} autoComplete="off" />
      </div>

      {state === 'error' && problem && <p className="ps-alert" role="alert">{problem} Your details are still here; you can send again.</p>}
      <button type="submit" className="ps-btn ps-btn-primary ps-btn-block" disabled={state === 'sending'} aria-disabled={state === 'sending'}>
        <Send size={18} aria-hidden="true" /> {state === 'sending' ? 'Sending…' : 'Send colour enquiry'}
      </button>
    </form>
  );
}
