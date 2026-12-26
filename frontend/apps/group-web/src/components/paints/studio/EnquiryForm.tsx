/**
 * EnquiryForm — name, phone, city, message. The shade, finish and pack size
 * come from the Shade Studio automatically and are sent with the enquiry.
 * Sends to POST /api/v1/store/bi-paints/shade-enquiries (FastAPI).
 */

import { forwardRef, useRef, useState, type FormEvent } from 'react';
import { CheckCircle2, Pencil, Send } from 'lucide-react';
import { QuoteError, sendShadeEnquiry } from '../../../api/catalog';
import NoTranslate from '../../../i18n/NoTranslate';
import { CONTACT } from './content';
import type { Finish, Shade } from './shades';

interface Props {
  shade: Shade;
  displayName: string;
  finish: Finish;
  pack: number;
  onChangeShade: () => void;
}

type Field = 'name' | 'phone' | 'city' | 'message';
type Errors = Partial<Record<Field, string>>;
const PHONE_RE = /^(?:\+91)?([6-9]\d{9})$/;
const CITY_RE = /^[A-Za-z .'-]{2,60}$/;

function validate(v: Record<Field, string>): Errors {
  const e: Errors = {};
  if (v.name.trim().length < 2) e.name = 'Please enter your name.';
  if (!PHONE_RE.test(v.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a valid 10-digit mobile number.';
  if (!CITY_RE.test(v.city.trim())) e.city = 'Enter your city or town.';
  if (v.message.length > 1000) e.message = 'Please keep the message under 1000 characters.';
  return e;
}

const EnquiryForm = forwardRef<HTMLElement, Props>(function EnquiryForm({ shade, displayName, finish, pack, onChangeShade }, ref) {
  const [values, setValues] = useState<Record<Field, string>>({ name: '', phone: '', city: '', message: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
  const [problem, setProblem] = useState('');
  const [reference, setReference] = useState('');
  const [sent, setSent] = useState<{ name: string; code: string } | null>(null);
  const honeypot = useRef<HTMLInputElement>(null);

  const set = (f: Field) => (e: { target: { value: string } }) => {
    setValues((v) => ({ ...v, [f]: e.target.value }));
    setErrors((er) => ({ ...er, [f]: undefined }));
  };
  const aria = (f: Field) => ({
    id: `ef-${f}`,
    'aria-invalid': errors[f] ? true : undefined,
    'aria-describedby': errors[f] ? `ef-${f}-err` : undefined,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    const first = (['name', 'phone', 'city', 'message'] as Field[]).find((f) => found[f]);
    if (first) {
      document.getElementById(`ef-${first}`)?.focus();
      return;
    }
    setState('sending');
    setProblem('');
    try {
      const res = await sendShadeEnquiry({
        name: values.name.trim(),
        phone: values.phone,
        city: values.city.trim(),
        message: values.message.trim() || undefined,
        shade_code: shade.code,
        shade_name: shade.name,
        shade_hex: shade.hex,
        finish,
        pack_litres: pack,
        website: honeypot.current?.value ?? '',
      });
      setReference(res.reference);
      setSent({ name: displayName, code: shade.code });
      setState('done');
    } catch (err) {
      setState('error');
      if (err instanceof QuoteError) {
        setProblem(err.message);
        setErrors(err.fieldErrors as Errors);
      } else {
        setProblem('Something went wrong. Please try again.');
      }
    }
  }

  return (
    <section ref={ref} id="enquire" className="ps-section ps-enquiry" aria-labelledby="ps-enq-t" tabIndex={-1}>
      <div className="ps-wrap ps-enquiry-grid">
        <div className="ps-section-head">
          <p className="ps-eyebrow">Enquiry</p>
          <h2 id="ps-enq-t">Ask us about this shade</h2>
          <p>Leave your number and our team will call you about the shade, quantity and price. Nothing is charged online.</p>
          <p className="ps-contact-line">
            Prefer to call? <a href={CONTACT.phoneHref}>{CONTACT.phoneDisplay}</a>
          </p>
        </div>

        {state === 'done' && sent ? (
          <div className="ps-card ps-success" role="status">
            <CheckCircle2 size={40} aria-hidden="true" />
            <h3>Thank you! Your enquiry is sent.</h3>
            <p>
              Reference <strong>{reference}</strong> for <NoTranslate as="strong">{sent.name}</NoTranslate> (
              <NoTranslate>{sent.code}</NoTranslate>). Our team will call you on {values.phone}.
            </p>
            <button type="button" className="ps-btn ps-btn-ghost" onClick={() => { setState('idle'); setValues((v) => ({ ...v, message: '' })); }}>
              Ask about another shade
            </button>
          </div>
        ) : (
          <form className="ps-card ps-form" onSubmit={submit} noValidate>
            <div className="ps-enq-shade">
              <span className="ps-enq-swatch" style={{ backgroundColor: shade.hex }} aria-hidden="true" />
              <div>
                <span className="ps-help">You are asking about</span>
                <strong><NoTranslate>{displayName}</NoTranslate> · <NoTranslate>{shade.code}</NoTranslate></strong>
                <span className="ps-help">{finish} finish · {pack} L pack</span>
              </div>
              <button type="button" className="ps-link-btn" onClick={onChangeShade}>
                <Pencil size={14} aria-hidden="true" /> Change
              </button>
            </div>

            <div className="ps-form-grid">
              <div className="ps-field">
                <label htmlFor="ef-name">Name</label>
                <input {...aria('name')} autoComplete="name" value={values.name} onChange={set('name')} maxLength={100} />
                {errors.name && <span id="ef-name-err" className="ps-err" role="alert">{errors.name}</span>}
              </div>
              <div className="ps-field">
                <label htmlFor="ef-phone">Mobile number</label>
                <input {...aria('phone')} type="tel" inputMode="tel" autoComplete="tel" value={values.phone}
                  onChange={set('phone')} maxLength={16} placeholder="98765 43210" />
                {errors.phone && <span id="ef-phone-err" className="ps-err" role="alert">{errors.phone}</span>}
              </div>
              <div className="ps-field ps-span-2">
                <label htmlFor="ef-city">City</label>
                <input {...aria('city')} autoComplete="address-level2" value={values.city} onChange={set('city')} maxLength={60} />
                {errors.city && <span id="ef-city-err" className="ps-err" role="alert">{errors.city}</span>}
              </div>
              <div className="ps-field ps-span-2">
                <label htmlFor="ef-message">Message <em>(optional)</em></label>
                <textarea {...aria('message')} value={values.message} onChange={set('message')} maxLength={1000}
                  placeholder="e.g. 2 bedrooms and a hall, about 900 sq ft" />
                {errors.message && <span id="ef-message-err" className="ps-err" role="alert">{errors.message}</span>}
              </div>
            </div>

            <div className="ps-honeypot" aria-hidden="true">
              <label htmlFor="ef-website">Website</label>
              <input ref={honeypot} id="ef-website" tabIndex={-1} autoComplete="off" />
            </div>

            {state === 'error' && problem && <p className="ps-alert" role="alert">{problem}</p>}
            <button type="submit" className="ps-btn ps-btn-primary ps-btn-block" disabled={state === 'sending'}>
              <Send size={18} aria-hidden="true" />
              {state === 'sending' ? 'Sending… (the server may take a minute to wake up)' : 'Send enquiry'}
            </button>
          </form>
        )}
      </div>
    </section>
  );
});

export default EnquiryForm;
