/**
 * CheckoutPage — /products/paints/checkout
 *
 * Contact details, optional business details (company, GSTIN) and the full
 * delivery address, then "Send order request". The browser checks every
 * field first (same rules as the backend), then the backend checks again.
 *
 * What the visitor types is kept in sessionStorage, so a refresh does not
 * lose it; it is cleared after a successful send.
 */

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { CheckCircle2, Lock, PhoneCall, Send } from 'lucide-react';
import { QuoteError, sendQuoteRequest } from '../../../api/catalog';
import { cartCount, cartLitres, clearCart, useCart, type CartLine } from './cart';
import { LineImage, shadeText, Steps } from './CartPage';
import { INDIAN_STATES } from './indianStates';
import { CART_PATH, linkTo, SHOP_LIST } from './navigation';

interface Form {
  name: string;
  phone: string;
  email: string;
  company: string;
  gstin: string;
  address_line1: string;
  address_line2: string;
  landmark: string;
  city: string;
  state: string;
  pincode: string;
  notes: string;
}
type Field = keyof Form;
type Errors = Partial<Record<Field, string>>;

const EMPTY: Form = {
  name: '', phone: '', email: '', company: '', gstin: '', address_line1: '', address_line2: '',
  landmark: '', city: '', state: '', pincode: '', notes: '',
};
const SAVE_KEY = 'bi-paints-checkout-v1';
const ORDER: Field[] = ['name', 'phone', 'email', 'company', 'gstin', 'address_line1', 'address_line2', 'landmark', 'city', 'state', 'pincode', 'notes'];

const PHONE_RE = /^(?:\+91)?([6-9]\d{9})$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PIN_RE = /^[1-9]\d{5}$/;
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CITY_RE = /^[A-Za-z .'-]{2,60}$/;

function validate(f: Form): Errors {
  const e: Errors = {};
  const name = f.name.trim();
  if (name.length < 2) e.name = 'Please enter your full name.';
  if (!PHONE_RE.test(f.phone.replace(/[\s-]/g, ''))) e.phone = 'Enter a valid 10-digit mobile number.';
  if (!EMAIL_RE.test(f.email.trim())) e.email = 'Enter a valid email address.';
  const gst = f.gstin.trim().toUpperCase().replace(/\s/g, '');
  if (gst && !GSTIN_RE.test(gst)) e.gstin = 'GSTIN has 15 characters, e.g. 24ABCDE1234F1Z5. Leave empty if you have none.';
  if (f.address_line1.trim().length < 5) e.address_line1 = 'Enter the building / plot number and street.';
  if (!CITY_RE.test(f.city.trim())) e.city = 'Enter your city or town.';
  if (!f.state) e.state = 'Choose your state.';
  if (!PIN_RE.test(f.pincode.replace(/\s/g, ''))) e.pincode = 'Enter the 6-digit PIN code.';
  if (f.notes.length > 1000) e.notes = 'Please keep notes under 1000 characters.';
  return e;
}

function loadSaved(): Form {
  try {
    return { ...EMPTY, ...JSON.parse(sessionStorage.getItem(SAVE_KEY) ?? '{}') };
  } catch {
    return EMPTY;
  }
}

function Input({ id, label, error, help, optional, children, span2 }: {
  id: Field; label: string; error?: string; help?: string; optional?: boolean; children: ReactNode; span2?: boolean;
}) {
  return (
    <div className={`pc-field ${span2 ? 'pc-span-2' : ''}`}>
      <label htmlFor={`co-${id}`}>{label} {optional && <em>(optional)</em>}</label>
      {children}
      {error ? <span id={`co-${id}-err`} className="pc-field-err" role="alert">{error}</span>
        : help && <span className="pc-field-help">{help}</span>}
    </div>
  );
}

function Summary({ lines, children }: { lines: CartLine[]; children?: ReactNode }) {
  return (
    <aside className="pc-box pc-box-pad pc-summary pc-sticky" aria-label="Order summary">
      <h2>Your order</h2>
      <div className="pc-mini-lines">
        {lines.map((l) => (
          <div key={l.sku} className="pc-mini-line">
            <LineImage line={l} />
            <div style={{ minWidth: 0 }}>
              <strong>{l.productName}</strong>
              <span>{[shadeText(l), `${l.packLitres} L`].filter(Boolean).join(' · ')}</span>
            </div>
            <span>× {l.quantity}</span>
          </div>
        ))}
      </div>
      <div className="pc-summary-row"><span>Packs</span><strong>{cartCount(lines)}</strong></div>
      <div className="pc-summary-row pc-summary-total"><span>Total quantity</span><strong>{cartLitres(lines)} litres</strong></div>
      {children}
    </aside>
  );
}

export default function CheckoutPage() {
  const lines = useCart();
  const [form, setForm] = useState<Form>(loadSaved);
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [problem, setProblem] = useState('');
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [done, setDone] = useState<{ reference: string; lines: CartLine[]; form: Form } | null>(null);
  const website = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.title = done ? 'Order request sent – BI Paints' : 'Delivery details – BI Paints';
  }, [done]);

  useEffect(() => {
    if (!done) sessionStorage.setItem(SAVE_KEY, JSON.stringify(form));
  }, [form, done]);

  const set = (field: Field) => (e: ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((errs) => ({ ...errs, [field]: undefined }));
  };
  const aria = (field: Field) => ({
    id: `co-${field}`,
    name: field,
    'aria-invalid': errors[field] ? true : undefined,
    'aria-describedby': errors[field] ? `co-${field}-err` : undefined,
  });

  async function submit(e: FormEvent) {
    e.preventDefault();
    setProblem('');
    const found = validate(form);
    setErrors(found);
    const first = ORDER.find((f) => found[f]);
    if (first) {
      document.getElementById(`co-${first}`)?.focus();
      return;
    }

    setSending(true);
    const opt = (v: string) => v.trim() || undefined;
    try {
      const result = await sendQuoteRequest({
        name: form.name.trim(),
        phone: form.phone,
        email: form.email.trim(),
        company: opt(form.company),
        gstin: opt(form.gstin.toUpperCase().replace(/\s/g, '')),
        address_line1: form.address_line1.trim(),
        address_line2: opt(form.address_line2),
        landmark: opt(form.landmark),
        city: form.city.trim(),
        state: form.state,
        pincode: form.pincode.replace(/\s/g, ''),
        notes: opt(form.notes),
        items: lines.map((l) => ({ sku: l.sku, quantity: l.quantity })),
        website: website.current?.value ?? '',
      });
      setDone({ reference: result.reference, lines, form });
      clearCart();
      sessionStorage.removeItem(SAVE_KEY);
      window.scrollTo({ top: 0 });
    } catch (err) {
      if (err instanceof QuoteError) {
        setProblem(err.message);
        setErrors(err.fieldErrors as Errors);
        setUnavailable(err.unavailableSkus);
      } else {
        setProblem('Something went wrong. Please try again.');
      }
    } finally {
      setSending(false);
    }
  }

  // ---------------------------------------------------------- success
  if (done) {
    const a = done.form;
    return (
      <div className="pc-root pc-page-top">
        <div className="pc-container" style={{ paddingTop: 28 }}>
          <Steps step={3} />
          <div className="pc-box pc-success">
            <div className="pc-success-icon"><CheckCircle2 size={38} aria-hidden="true" /></div>
            <h1>Thank you, {a.name.split(' ')[0]}! Your order request is sent.</h1>
            <p>Please note your reference number:</p>
            <div className="pc-ref">{done.reference}</div>
            <div className="pc-next">
              <h2 className="pc-section-title" style={{ marginBottom: 4 }}>What happens next</h2>
              <ol>
                <li><b>1</b><span>Our sales team checks stock and prepares a <strong>quotation</strong> with price, GST and delivery charges.</span></li>
                <li><b>2</b><span>We contact you on <strong>{a.phone}</strong> or <strong>{a.email}</strong>.</span></li>
                <li><b>3</b><span>When you confirm, we deliver to <strong>{[a.address_line1, a.city, a.state, a.pincode].join(', ')}</strong>.</span></li>
              </ol>
            </div>
            <div className="pc-box" style={{ textAlign: 'left' }}>
              {done.lines.map((l) => (
                <div key={l.sku} className="pc-line">
                  <LineImage line={l} />
                  <div>
                    <h3>{l.productName}</h3>
                    <div className="pc-line-meta">
                      {shadeText(l) && <span>{shadeText(l)}</span>}
                      <span>{l.packLitres} L × {l.quantity}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <p className="pc-summary-note" style={{ marginTop: 18 }}>
              Questions? Call <a className="pc-link" href="tel:+917211168101">+91 72111 68101</a> and mention {done.reference}.
            </p>
            <a className="pc-btn pc-btn-dark" style={{ marginTop: 12 }} href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>
              Continue shopping
            </a>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------- empty cart
  if (lines.length === 0) {
    return (
      <div className="pc-root pc-page-top">
        <div className="pc-container" style={{ paddingTop: 28 }}>
          <div className="pc-message">
            <strong>Your cart is empty</strong>
            Add products to your cart first, then enter your delivery details.
            <div><a className="pc-btn pc-btn-dark" href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>Go to the shop</a></div>
          </div>
        </div>
      </div>
    );
  }

  // ------------------------------------------------------------- form
  return (
    <div className="pc-root pc-page-top">
      <div className="pc-container" style={{ paddingTop: 28 }}>
        <Steps step={2} />
        <div className="pc-page-head">
          <h1>Delivery details</h1>
          <p>Tell us who you are and where to deliver. No payment is taken online.</p>
        </div>

        <div className="pc-two-col">
          <form className="pc-box pc-form" onSubmit={submit} noValidate>
            <fieldset>
              <legend>Contact details</legend>
              <p className="pc-form-hint">We will send the quotation to you.</p>
              <div className="pc-fields">
                <Input id="name" label="Full name" error={errors.name} span2>
                  <input {...aria('name')} autoComplete="name" value={form.name} onChange={set('name')} maxLength={100} />
                </Input>
                <Input id="phone" label="Mobile number" error={errors.phone} help="10 digits, e.g. 98765 43210">
                  <input {...aria('phone')} type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} maxLength={16} />
                </Input>
                <Input id="email" label="Email" error={errors.email}>
                  <input {...aria('email')} type="email" autoComplete="email" value={form.email} onChange={set('email')} maxLength={254} />
                </Input>
              </div>
            </fieldset>

            <fieldset>
              <legend>Business details</legend>
              <p className="pc-form-hint">Add these if you need a GST invoice.</p>
              <div className="pc-fields">
                <Input id="company" label="Company name" optional error={errors.company}>
                  <input {...aria('company')} autoComplete="organization" value={form.company} onChange={set('company')} maxLength={150} />
                </Input>
                <Input id="gstin" label="GSTIN" optional error={errors.gstin} help="15 characters">
                  <input {...aria('gstin')} value={form.gstin} onChange={set('gstin')} maxLength={15}
                    style={{ textTransform: 'uppercase' }} autoCapitalize="characters" spellCheck={false} />
                </Input>
              </div>
            </fieldset>

            <fieldset>
              <legend>Delivery address</legend>
              <p className="pc-form-hint">Where should the material be delivered?</p>
              <div className="pc-fields">
                <Input id="address_line1" label="Building / plot no., street" error={errors.address_line1} span2>
                  <input {...aria('address_line1')} autoComplete="address-line1" value={form.address_line1} onChange={set('address_line1')}
                    maxLength={200} placeholder="e.g. Plot 12, GIDC Industrial Estate" />
                </Input>
                <Input id="address_line2" label="Area / locality" optional error={errors.address_line2}>
                  <input {...aria('address_line2')} autoComplete="address-line2" value={form.address_line2} onChange={set('address_line2')} maxLength={200} />
                </Input>
                <Input id="landmark" label="Landmark" optional error={errors.landmark}>
                  <input {...aria('landmark')} value={form.landmark} onChange={set('landmark')} maxLength={100} placeholder="e.g. Near water tank" />
                </Input>
                <Input id="city" label="City / town" error={errors.city}>
                  <input {...aria('city')} autoComplete="address-level2" value={form.city} onChange={set('city')} maxLength={60} />
                </Input>
                <Input id="pincode" label="PIN code" error={errors.pincode}>
                  <input {...aria('pincode')} inputMode="numeric" autoComplete="postal-code" value={form.pincode} onChange={set('pincode')} maxLength={7} />
                </Input>
                <Input id="state" label="State / UT" error={errors.state} span2>
                  <select {...aria('state')} autoComplete="address-level1" value={form.state} onChange={set('state')}>
                    <option value="">Choose your state</option>
                    {INDIAN_STATES.map((s) => <option key={s} value={s}>{s}</option>)}
                  </select>
                </Input>
                <Input id="notes" label="Notes for our team" optional error={errors.notes} span2
                  help="Required delivery date, unloading facility, site timings…">
                  <textarea {...aria('notes')} value={form.notes} onChange={set('notes')} maxLength={1000} />
                </Input>
              </div>
              {/* Honeypot: hidden from people, bots fill it in */}
              <div className="pc-honeypot" aria-hidden="true">
                <label htmlFor="co-website">Website</label>
                <input ref={website} id="co-website" tabIndex={-1} autoComplete="off" />
              </div>
            </fieldset>

            <div style={{ padding: '0 22px 22px' }}>
              {problem && <p className="pc-alert pc-alert-err" role="alert" style={{ marginBottom: 14 }}>{problem}</p>}
              {unavailable.length > 0 && (
                <p className="pc-alert pc-alert-info" style={{ marginBottom: 14 }}>
                  Not available any more: {lines.filter((l) => unavailable.includes(l.sku)).map((l) => `${l.productName} ${shadeText(l) ?? ''} ${l.packLitres} L`).join('; ')}.{' '}
                  <a className="pc-link" href={CART_PATH} onClick={linkTo(CART_PATH)}>Edit cart</a>
                </p>
              )}
              <button type="submit" className="pc-btn pc-btn-primary pc-btn-block" disabled={sending}>
                <Send size={18} aria-hidden="true" /> {sending ? 'Sending… (the server may take a minute to wake up)' : 'Send order request'}
              </button>
              <p className="pc-summary-note" style={{ display: 'flex', gap: 8 }}>
                <Lock size={15} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
                Your details are used only to prepare your quotation and delivery.
              </p>
            </div>
          </form>

          <Summary lines={lines}>
            <a className="pc-btn pc-btn-outline pc-btn-block" href={CART_PATH} onClick={linkTo(CART_PATH)}>Edit cart</a>
            <p className="pc-summary-note" style={{ display: 'flex', gap: 8 }}>
              <PhoneCall size={15} aria-hidden="true" style={{ flex: 'none', marginTop: 2 }} />
              Prefer to talk? Call +91 72111 68101.
            </p>
          </Summary>
        </div>
      </div>
    </div>
  );
}
