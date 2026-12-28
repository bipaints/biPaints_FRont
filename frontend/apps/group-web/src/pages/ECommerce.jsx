/**
 * ECommerce.jsx — /ecommerce: the shopping hub for all six BI businesses (Step 2, Dec 2026).
 *
 * Sections (same building blocks as the rest of the site: Foundation / Businesses page):
 *  1. Compact hero      – headline, product search (opens the BI Paints shop list),
 *                         "Shop products" and "Request a bulk quote"
 *  2. Shop by business  – six cards: photo, one line, how you can order today, correct button
 *  3. Featured products – from the LIVE catalogue API only (BI Paints for now)
 *  4. How ordering works – four steps
 *  5. Bulk / B2B quote  – form → POST /api/v1/bulk-quotes (saved + e-mailed to sales)  (#bulk-quote)
 *  6. Delivery & support, then FAQ
 *
 * Rules: no invented products, prices, reviews or delivery promises. Online payment is OFF
 * (ONLINE_PAYMENTS_ENABLED in src/data/commerce.ts); the FAQ / support text says so.
 * Text lives in src/locales/en.ts under `commerce.*`.
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, CheckCircle2, ChevronDown, Mail, MessageCircle, PackageCheck, Phone, Search, ShoppingBag, Truck, Wallet } from 'lucide-react';
import { cardUp, fadeUp, fadeUpSmall, staggerContainer, viewportOnce } from '../lib/motion';
import { useLanguage } from '../context/LanguageContext';
import { BUSINESS_ROUTES } from '../data/businessData';
import { getProducts, QuoteError, sendBulkQuote } from '../api/catalog';
import { ProductCard, ProductGridSkeleton } from '../components/paints/shop/ui';
import { listMemory } from '../components/paints/shop/listMemory';
import { linkTo, navigate, SHOP_LIST } from '../components/paints/shop/navigation';
import { ONLINE_PAYMENTS_ENABLED } from '../data/commerce';

const GOLD = '#c8963e';
const INK = '#0f1f3d';
const BODY = '#20252b';
const MUTED = '#5b6270';
const BORDER = '1px solid rgba(13,25,48,0.1)';
const GUTTER = 'px-6 sm:px-10 lg:px-35';

// How each business takes orders today (ORDER TYPES in the brief).
//   cart         → cart + quotation request (BI Paints shop)
//   consultation → design consultation (no cart)
//   enquiry      → enquiry only
//   info         → information and enquiry only (no cart, no medical claims)
//   rfq          → request for quotation
// Text: commerce.businesses.items (same order). Names: businesses.items (same order as /products).
const BUSINESSES = [
  { key: 'paints', orderType: 'cart', image: '/businesses/paints-feature-bi-paints-range.jpg', shopHref: SHOP_LIST },
  { key: 'modular', orderType: 'consultation', image: '/businesses/modular-hero.jpg' },
  { key: 'electronics', orderType: 'enquiry', image: '/businesses/electronics-panel.jpg' },
  { key: 'agriculture', orderType: 'enquiry', image: '/businesses/agriculture-hero.jpg' },
  { key: 'homeopathy', orderType: 'info', image: '/businesses/homeopathic-hero.jpg' },
  { key: 'engineering', orderType: 'rfq', image: '/businesses/engineering-hero.jpg' },
];

const STEP_ICONS = [ShoppingBag, MessageCircle, PackageCheck, Truck];
const SUPPORT_ICONS = [Truck, Wallet, Phone];
const FEATURED_COUNT = 6;

// Client checks = same rules as the API (backend/app/catalog/bulk_quotes.py)
const PHONE_RE = /^(?:\+91)?[6-9]\d{9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const GSTIN_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const CITY_RE = /^[A-Za-z .'-]{2,60}$/;

function Eyebrow({ children, light = false }) {
  return (
    <p className="font-inter uppercase m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-eyebrow)', letterSpacing: '2px', color: light ? GOLD : '#8a6a2e' }}>
      {children}
    </p>
  );
}

function SectionHead({ eyebrow, heading, description, center = true }) {
  return (
    <motion.div
      variants={fadeUp}
      className={`flex flex-col ${center ? 'items-center text-center mx-auto' : 'items-start'}`}
      style={{ gap: 12, maxWidth: 720 }}
    >
      <Eyebrow>{eyebrow}</Eyebrow>
      <h2 className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', lineHeight: 1.2, color: INK }}>
        {heading}
      </h2>
      {description && (
        <p className="m-0" style={{ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: MUTED }}>
          {description}
        </p>
      )}
    </motion.div>
  );
}

const goldBtn = {
  gap: 10,
  background: GOLD,
  color: INK,
  padding: 'var(--btn-pad)',
  borderRadius: 24,
  fontWeight: 700,
  fontSize: 14,
  letterSpacing: '0.5px',
  border: 0,
};

// ─────────────────────────────────────────────────────────
// 1. HERO (compact)
// ─────────────────────────────────────────────────────────
function CommerceHero({ onBulk }) {
  const { t } = useLanguage();
  const [query, setQuery] = useState('');

  function search(e) {
    e.preventDefault();
    Object.assign(listMemory, { query: query.trim(), category: '', focusSearch: !query.trim() });
    navigate(SHOP_LIST);
  }

  return (
    <section className="relative overflow-hidden" style={{ background: INK, paddingTop: 'calc(var(--header-height) + 56px)', paddingBottom: 64 }}>
      <img
        src="/businesses/businesses-hero-daylight-office.jpg"
        alt=""
        className="absolute inset-0 w-full h-full object-cover"
        style={{ opacity: 0.18, objectPosition: '70% center' }}
      />
      <div aria-hidden="true" className="absolute inset-0" style={{ background: 'linear-gradient(90deg, rgba(15,31,61,0.95) 0%, rgba(15,31,61,0.75) 100%)' }} />
      <motion.div initial="hidden" animate="visible" variants={staggerContainer(0.12)} className={`relative flex flex-col items-start ${GUTTER}`} style={{ gap: 18 }}>
        <motion.div variants={fadeUpSmall}>
          <Eyebrow light>{t('commerce.hero.eyebrow')}</Eyebrow>
        </motion.div>
        <motion.h1 variants={fadeUp} className="m-0 text-[32px] sm:text-[44px]" style={{ fontWeight: 700, lineHeight: 1.15, color: '#ffffff', maxWidth: 760 }}>
          {t('commerce.hero.title')}
        </motion.h1>
        <motion.p variants={fadeUp} className="m-0" style={{ fontSize: 16, lineHeight: 1.7, color: 'rgba(255,255,255,0.85)', maxWidth: 640 }}>
          {t('commerce.hero.description')}
        </motion.p>

        <motion.form variants={fadeUp} role="search" onSubmit={search} className="flex w-full items-center bg-white" style={{ maxWidth: 560, borderRadius: 999, padding: 6, gap: 8, marginTop: 6 }}>
          <label htmlFor="commerce-q" className="sr-only">
            {t('commerce.hero.searchLabel')}
          </label>
          <Search size={18} color={MUTED} aria-hidden="true" style={{ marginLeft: 12, flexShrink: 0 }} />
          <input
            id="commerce-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('commerce.hero.searchPlaceholder')}
            className="flex-1 min-w-0 outline-none bg-transparent"
            style={{ fontSize: 15, color: INK, padding: '8px 4px' }}
          />
          <button type="submit" className="cursor-pointer inline-flex items-center" style={{ ...goldBtn, padding: '10px 20px' }}>
            {t('commerce.hero.searchButton')}
          </button>
        </motion.form>

        <motion.div variants={fadeUpSmall} className="flex flex-wrap items-center" style={{ gap: 12, marginTop: 4 }}>
          <a href={SHOP_LIST} onClick={linkTo(SHOP_LIST)} className="inline-flex items-center" style={goldBtn}>
            {t('commerce.hero.shopCta')} <ArrowRight size={16} />
          </a>
          <button
            type="button"
            onClick={() => onBulk()}
            className="inline-flex items-center rounded-full cursor-pointer"
            style={{ gap: 10, padding: 'var(--btn-pad)', border: '1.5px solid rgba(255,255,255,0.7)', background: 'transparent', color: '#ffffff', fontWeight: 600, fontSize: 15 }}
          >
            {t('commerce.hero.bulkCta')}
          </button>
        </motion.div>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// 2. SHOP BY BUSINESS
// ─────────────────────────────────────────────────────────
function BusinessCard({ business, onEnquire }) {
  const { t } = useLanguage();
  const isCart = business.orderType === 'cart';
  return (
    <motion.article
      variants={cardUp}
      className="flex flex-col h-full overflow-hidden bg-white"
      style={{ border: '1px solid #eaeaea', borderRadius: 12, boxShadow: '0px 4px 12px rgba(15,31,61,0.05)' }}
    >
      <div className="relative w-full overflow-hidden" style={{ height: 190 }}>
        <img src={business.image} alt="" loading="lazy" className="absolute inset-0 w-full h-full object-cover" />
        <span
          className="absolute inline-flex items-center font-inter"
          style={{
            left: 14,
            top: 14,
            gap: 6,
            padding: '5px 10px',
            borderRadius: 999,
            fontSize: 11.5,
            fontWeight: 700,
            letterSpacing: '0.3px',
            background: isCart ? '#e7f6ec' : '#ffffff',
            color: isCart ? '#14532d' : INK,
            boxShadow: '0 4px 12px rgba(0,0,0,0.12)',
          }}
        >
          {isCart && <ShoppingBag size={12} aria-hidden="true" />}
          {t(`commerce.businesses.status.${business.orderType}`)}
        </span>
      </div>
      <div className="flex flex-col flex-1" style={{ gap: 10, padding: 20 }}>
        <h3 className="m-0 notranslate" translate="no" style={{ fontWeight: 700, fontSize: 19, color: INK, fontFamily: 'var(--font-serif)' }}>
          {business.name}
        </h3>
        <p className="m-0 flex-1" style={{ fontSize: 14, lineHeight: 1.55, color: BODY }}>
          {business.line}
        </p>
        <div className="flex flex-wrap items-center" style={{ gap: 14, marginTop: 6 }}>
          {isCart ? (
            <a href={business.shopHref} onClick={linkTo(business.shopHref)} className="inline-flex items-center" style={{ ...goldBtn, padding: '9px 18px', fontSize: 13.5 }}>
              {business.cta} <ArrowRight size={15} />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => onEnquire(business.key)}
              className="inline-flex items-center rounded-full cursor-pointer"
              style={{ gap: 8, padding: '9px 18px', border: `1.5px solid ${INK}`, background: '#ffffff', color: INK, fontWeight: 700, fontSize: 13.5 }}
            >
              {business.cta} <ArrowRight size={15} />
            </button>
          )}
          <a href={BUSINESS_ROUTES[business.key]} className="underline underline-offset-4" style={{ fontSize: 13.5, fontWeight: 600, color: '#1a5276' }}>
            {t('commerce.businesses.learnMore')}
          </a>
        </div>
      </div>
    </motion.article>
  );
}

function ShopByBusiness({ businesses, onEnquire }) {
  const { t } = useLanguage();
  return (
    <section id="shop-by-business" className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.1 }} variants={staggerContainer(0.1)} className={`flex flex-col ${GUTTER}`} style={{ gap: 40 }}>
        <SectionHead eyebrow={t('commerce.businesses.eyebrow')} heading={t('commerce.businesses.heading')} description={t('commerce.businesses.description')} />
        <motion.div variants={staggerContainer(0.06)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ gap: 24 }}>
          {businesses.map((b) => (
            <BusinessCard key={b.key} business={b} onEnquire={onEnquire} />
          ))}
        </motion.div>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// 3. FEATURED PRODUCTS (live catalogue only)
// ─────────────────────────────────────────────────────────
/** One product per category (so the list is varied), first FEATURED_COUNT. */
function pickFeatured(products) {
  const seen = new Set();
  const out = [];
  for (const p of products) {
    if (seen.has(p.category.slug)) continue;
    seen.add(p.category.slug);
    out.push(p);
    if (out.length === FEATURED_COUNT) break;
  }
  return out;
}

function FeaturedProducts() {
  const { t } = useLanguage();
  const [state, setState] = useState({ status: 'loading', products: [] });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const c = new AbortController();
    setState({ status: 'loading', products: [] });
    getProducts('', c.signal)
      .then((ps) => setState({ status: 'ready', products: pickFeatured(ps) }))
      .catch(() => {
        if (!c.signal.aborted) setState({ status: 'error', products: [] });
      });
    return () => c.abort();
  }, [attempt]);

  return (
    <section style={{ background: '#f9fafb', borderTop: BORDER, borderBottom: BORDER, paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <motion.div initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.05 }} variants={staggerContainer(0.1)} className={`flex flex-col ${GUTTER}`} style={{ gap: 36 }}>
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between" style={{ gap: 16 }}>
          <SectionHead eyebrow={t('commerce.featured.eyebrow')} heading={t('commerce.featured.heading')} description={t('commerce.featured.description')} center={false} />
          <a href={SHOP_LIST} onClick={linkTo(SHOP_LIST)} className="inline-flex items-center self-start sm:self-auto shrink-0" style={{ gap: 8, fontWeight: 700, fontSize: 14, color: '#1a5276' }}>
            {t('commerce.featured.viewAll')} <ArrowRight size={16} />
          </a>
        </div>

        {/* .pc-root gives the shop's product cards their colours (background kept transparent here) */}
        <div className="pc-root" style={{ background: 'transparent', paddingBottom: 0 }} aria-live="polite" aria-busy={state.status === 'loading'}>
          {state.status === 'loading' && <ProductGridSkeleton count={FEATURED_COUNT} />}
          {state.status === 'error' && (
            <div role="alert" className="flex flex-col items-center text-center bg-white" style={{ gap: 12, padding: 32, borderRadius: 12, border: BORDER }}>
              <p className="m-0" style={{ color: BODY }}>{t('commerce.featured.error')}</p>
              <button type="button" onClick={() => setAttempt((n) => n + 1)} className="cursor-pointer" style={{ ...goldBtn, padding: '9px 18px' }}>
                {t('commerce.featured.retry')}
              </button>
            </div>
          )}
          {state.status === 'ready' && state.products.length === 0 && <p style={{ color: MUTED }}>{t('commerce.featured.empty')}</p>}
          {state.status === 'ready' && state.products.length > 0 && (
            <div className="pc-grid">
              {state.products.map((p) => (
                <ProductCard key={p.slug} product={p} />
              ))}
            </div>
          )}
        </div>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// 4. HOW ORDERING WORKS
// ─────────────────────────────────────────────────────────
function OrderingSteps() {
  const { t } = useLanguage();
  const steps = t('commerce.steps.items');
  return (
    <section className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <motion.div initial="hidden" whileInView="visible" viewport={viewportOnce} variants={staggerContainer(0.1)} className={`flex flex-col ${GUTTER}`} style={{ gap: 40 }}>
        <SectionHead eyebrow={t('commerce.steps.eyebrow')} heading={t('commerce.steps.heading')} />
        <motion.ol variants={staggerContainer(0.08)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 m-0 p-0 list-none" style={{ gap: 24 }}>
          {steps.map((s, i) => {
            const Icon = STEP_ICONS[i];
            return (
              <motion.li key={s.title} variants={cardUp} className="flex flex-col bg-white" style={{ gap: 16, padding: 28, borderRadius: 12, border: BORDER, boxShadow: '0px 8px 8px rgba(0,0,0,0.02)' }}>
                <div className="flex items-center justify-between">
                  <span aria-hidden="true" style={{ fontWeight: 800, fontSize: 30, color: '#a87a2c' }}>
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <Icon size={24} color={GOLD} strokeWidth={1.75} aria-hidden="true" />
                </div>
                <h3 className="m-0" style={{ fontWeight: 700, fontSize: 19, color: INK }}>
                  <span className="sr-only">{`Step ${i + 1}: `}</span>
                  {s.title}
                </h3>
                <p className="m-0" style={{ fontSize: 14, lineHeight: 1.55, color: BODY }}>
                  {s.text}
                </p>
              </motion.li>
            );
          })}
        </motion.ol>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// 5. BULK / B2B QUOTE FORM
// ─────────────────────────────────────────────────────────
const EMPTY = { company: '', gstin: '', business: '', requirement: '', quantity: '', name: '', city: '', phone: '', email: '', website: '' };

function validate(v) {
  const e = {};
  if (v.company.trim().length < 2) e.company = 'company';
  if (v.gstin.trim() && !GSTIN_RE.test(v.gstin.trim().toUpperCase().replace(/\s/g, ''))) e.gstin = 'gstin';
  if (!v.business) e.business = 'business';
  if (v.requirement.trim().length < 10) e.requirement = 'requirement';
  if (!v.quantity.trim()) e.quantity = 'quantity';
  if (v.name.trim().length < 2) e.name = 'name';
  if (!CITY_RE.test(v.city.trim())) e.city = 'city';
  if (!PHONE_RE.test(v.phone.replace(/[\s-]/g, ''))) e.phone = 'phone';
  if (!EMAIL_RE.test(v.email.trim())) e.email = 'email';
  return e;
}

function Field({ id, label, hint, error, children }) {
  return (
    <div className="flex flex-col" style={{ gap: 6 }}>
      <label htmlFor={id} style={{ fontSize: 13.5, fontWeight: 600, color: INK }}>
        {label}
      </label>
      {children}
      {hint && !error && (
        <span id={`${id}-hint`} style={{ fontSize: 12.5, color: MUTED }}>
          {hint}
        </span>
      )}
      {error && (
        <span id={`${id}-error`} role="alert" style={{ fontSize: 12.5, color: '#b91c1c' }}>
          {error}
        </span>
      )}
    </div>
  );
}

const inputStyle = (invalid) => ({
  width: '100%',
  padding: '11px 14px',
  borderRadius: 10,
  border: `1.5px solid ${invalid ? '#b91c1c' : '#d1d5db'}`,
  fontSize: 15,
  color: INK,
  background: '#ffffff',
});

function BulkQuoteForm({ businesses, presetBusiness, formRef }) {
  const { t } = useLanguage();
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle'); // idle | sending | slow | done | error
  const [message, setMessage] = useState('');
  const [reference, setReference] = useState('');

  // A business card's button preselects the business.
  useEffect(() => {
    if (presetBusiness) setValues((v) => ({ ...v, business: presetBusiness.key }));
  }, [presetBusiness]);

  const set = (k) => (e) => setValues((v) => ({ ...v, [k]: e.target.value }));
  const errText = (k) => (errors[k] ? (errors[k] === k ? t(`commerce.bulk.errors.${k}`) : errors[k]) : '');
  const a11y = (k, hint = false) => ({
    'aria-invalid': errors[k] ? true : undefined,
    'aria-describedby': errors[k] ? `bq-${k}-error` : hint ? `bq-${k}-hint` : undefined,
  });

  async function submit(e) {
    e.preventDefault();
    const found = validate(values);
    setErrors(found);
    if (Object.keys(found).length) {
      const first = Object.keys(EMPTY).find((k) => found[k]);
      document.getElementById(`bq-${first}`)?.focus();
      return;
    }
    setStatus('sending');
    setMessage('');
    const slow = window.setTimeout(() => setStatus((s) => (s === 'sending' ? 'slow' : s)), 6000);
    try {
      const res = await sendBulkQuote({
        company: values.company.trim(),
        gstin: values.gstin.trim() ? values.gstin.trim().toUpperCase().replace(/\s/g, '') : null,
        business: values.business,
        requirement: values.requirement.trim(),
        quantity: values.quantity.trim(),
        name: values.name.trim(),
        city: values.city.trim(),
        phone: values.phone.trim(),
        email: values.email.trim(),
        website: values.website,
      });
      setReference(res.reference);
      setStatus('done');
      setValues(EMPTY);
    } catch (err) {
      if (err instanceof QuoteError && err.status === 422) setErrors(err.fieldErrors);
      setMessage(err instanceof Error ? err.message : String(err));
      setStatus('error');
    } finally {
      window.clearTimeout(slow);
    }
  }

  if (status === 'done') {
    return (
      <div ref={formRef} tabIndex={-1} role="status" className="flex flex-col items-start bg-white outline-none" style={{ gap: 14, padding: 32, borderRadius: 16, border: BORDER }}>
        <CheckCircle2 size={36} color="#15803d" aria-hidden="true" />
        <h3 className="m-0" style={{ fontWeight: 700, fontSize: 22, color: INK }}>
          {t('commerce.bulk.successTitle')}
        </h3>
        <p className="m-0" style={{ fontSize: 15, lineHeight: 1.6, color: BODY }}>
          {t('commerce.bulk.success', { ref: reference })}
        </p>
        <button type="button" onClick={() => setStatus('idle')} className="cursor-pointer underline underline-offset-4" style={{ background: 'none', border: 0, padding: 0, fontWeight: 600, color: '#1a5276' }}>
          {t('commerce.bulk.another')}
        </button>
      </div>
    );
  }

  const busy = status === 'sending' || status === 'slow';
  const f = (k) => `bq-${k}`;

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="grid grid-cols-1 sm:grid-cols-2 bg-white" style={{ gap: 16, padding: 'clamp(20px, 3vw, 32px)', borderRadius: 16, border: BORDER, boxShadow: '0 20px 40px -28px rgba(15,31,61,0.35)' }}>
      <Field id={f('company')} label={t('commerce.bulk.fields.company')} error={errText('company')}>
        <input id={f('company')} value={values.company} onChange={set('company')} autoComplete="organization" maxLength={150} style={inputStyle(errors.company)} {...a11y('company')} />
      </Field>
      <Field id={f('gstin')} label={t('commerce.bulk.fields.gstin')} error={errText('gstin')}>
        <input id={f('gstin')} value={values.gstin} onChange={set('gstin')} maxLength={15} className="notranslate" translate="no" style={{ ...inputStyle(errors.gstin), textTransform: 'uppercase' }} {...a11y('gstin')} />
      </Field>
      <div className="sm:col-span-2">
        <Field id={f('business')} label={t('commerce.bulk.fields.business')} error={errText('business')}>
          <select id={f('business')} value={values.business} onChange={set('business')} style={inputStyle(errors.business)} {...a11y('business')}>
            <option value="">{t('commerce.bulk.fields.businessPlaceholder')}</option>
            {businesses.map((b) => (
              <option key={b.key} value={b.key}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <div className="sm:col-span-2">
        <Field id={f('requirement')} label={t('commerce.bulk.fields.requirement')} hint={t('commerce.bulk.fields.requirementHint')} error={errText('requirement')}>
          <textarea id={f('requirement')} value={values.requirement} onChange={set('requirement')} rows={4} maxLength={2000} style={{ ...inputStyle(errors.requirement), resize: 'vertical' }} {...a11y('requirement', true)} />
        </Field>
      </div>
      <Field id={f('quantity')} label={t('commerce.bulk.fields.quantity')} hint={t('commerce.bulk.fields.quantityHint')} error={errText('quantity')}>
        <input id={f('quantity')} value={values.quantity} onChange={set('quantity')} maxLength={100} style={inputStyle(errors.quantity)} {...a11y('quantity', true)} />
      </Field>
      <Field id={f('city')} label={t('commerce.bulk.fields.city')} error={errText('city')}>
        <input id={f('city')} value={values.city} onChange={set('city')} autoComplete="address-level2" maxLength={60} style={inputStyle(errors.city)} {...a11y('city')} />
      </Field>
      <Field id={f('name')} label={t('commerce.bulk.fields.name')} error={errText('name')}>
        <input id={f('name')} value={values.name} onChange={set('name')} autoComplete="name" maxLength={100} style={inputStyle(errors.name)} {...a11y('name')} />
      </Field>
      <Field id={f('phone')} label={t('commerce.bulk.fields.phone')} error={errText('phone')}>
        <input id={f('phone')} type="tel" value={values.phone} onChange={set('phone')} autoComplete="tel" inputMode="tel" maxLength={16} style={inputStyle(errors.phone)} {...a11y('phone')} />
      </Field>
      <div className="sm:col-span-2">
        <Field id={f('email')} label={t('commerce.bulk.fields.email')} error={errText('email')}>
          <input id={f('email')} type="email" value={values.email} onChange={set('email')} autoComplete="email" maxLength={254} style={inputStyle(errors.email)} {...a11y('email')} />
        </Field>
      </div>

      {/* Honeypot for spam bots: hidden from people and screen readers */}
      <div aria-hidden="true" style={{ position: 'absolute', left: '-10000px', width: 1, height: 1, overflow: 'hidden' }}>
        <label htmlFor="bq_hp_field">Leave this empty</label>
        <input id="bq_hp_field" tabIndex={-1} autoComplete="off" value={values.website} onChange={set('website')} />
      </div>

      <div className="sm:col-span-2 flex flex-col items-start" style={{ gap: 10 }}>
        <button type="submit" disabled={busy} className="inline-flex items-center cursor-pointer disabled:opacity-70 disabled:cursor-wait" style={goldBtn}>
          {busy ? t('commerce.bulk.sending') : t('commerce.bulk.submit')} {!busy && <ArrowRight size={16} />}
        </button>
        <p role="status" aria-live="polite" className="m-0" style={{ fontSize: 13.5, color: status === 'error' ? '#b91c1c' : MUTED }}>
          {status === 'slow' ? t('commerce.bulk.slow') : status === 'error' ? message : ''}
        </p>
      </div>
    </form>
  );
}

function BulkQuote({ businesses, presetBusiness, formRef }) {
  const { t } = useLanguage();
  const points = t('commerce.bulk.points');
  return (
    <section id="bulk-quote" style={{ background: '#f5f3ee', paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)', scrollMarginTop: 'var(--header-height)' }}>
      <div className={`grid grid-cols-1 lg:grid-cols-5 ${GUTTER}`} style={{ gap: 40 }}>
        <div className="lg:col-span-2 flex flex-col items-start" style={{ gap: 16 }}>
          <Eyebrow>{t('commerce.bulk.eyebrow')}</Eyebrow>
          <h2 className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', lineHeight: 1.2, color: INK }}>
            {t('commerce.bulk.heading')}
          </h2>
          <p className="m-0" style={{ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: BODY }}>
            {t('commerce.bulk.description')}
          </p>
          <ul className="m-0 p-0 list-none flex flex-col" style={{ gap: 10, marginTop: 4 }}>
            {points.map((p) => (
              <li key={p} className="flex items-start" style={{ gap: 10, fontSize: 15, color: INK }}>
                <CheckCircle2 size={18} color={GOLD} className="shrink-0" style={{ marginTop: 2 }} aria-hidden="true" />
                {p}
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:col-span-3 relative">
          <BulkQuoteForm businesses={businesses} presetBusiness={presetBusiness} formRef={formRef} />
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// 6. DELIVERY & SUPPORT, then FAQ
// ─────────────────────────────────────────────────────────
function SupportAndFaq() {
  const { t } = useLanguage();
  const support = t('commerce.support.items');
  const faq = t('commerce.faq.items');
  return (
    <section className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <div className={`flex flex-col ${GUTTER}`} style={{ gap: 56 }}>
        <div className="flex flex-col" style={{ gap: 32 }}>
          <SectionHead eyebrow={t('commerce.support.eyebrow')} heading={t('commerce.support.heading')} />
          <ul className="grid grid-cols-1 md:grid-cols-3 m-0 p-0 list-none" style={{ gap: 24 }}>
            {support.map((s, i) => {
              const Icon = SUPPORT_ICONS[i];
              return (
                <li key={s.title} className="flex flex-col" style={{ gap: 12, padding: 28, borderRadius: 12, border: BORDER, background: '#f9fafb' }}>
                  <span className="inline-flex items-center justify-center" style={{ width: 44, height: 44, borderRadius: 12, background: 'rgba(200,150,62,0.14)' }}>
                    <Icon size={20} color="#8a6a2e" aria-hidden="true" />
                  </span>
                  <h3 className="m-0" style={{ fontWeight: 700, fontSize: 19, color: INK }}>
                    {s.title}
                  </h3>
                  <p className="m-0" style={{ fontSize: 14.5, lineHeight: 1.6, color: BODY }}>
                    {s.text}
                  </p>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap" style={{ gap: 20 }}>
            <a href="tel:+917211168101" className="inline-flex items-center notranslate" translate="no" style={{ gap: 8, fontWeight: 700, color: INK }}>
              <Phone size={18} color="#8a6a2e" aria-hidden="true" /> +91 72111 68101
            </a>
            <a href="mailto:info@bipaints.com" className="inline-flex items-center notranslate" translate="no" style={{ gap: 8, fontWeight: 700, color: INK }}>
              <Mail size={18} color="#8a6a2e" aria-hidden="true" /> info@bipaints.com
            </a>
          </div>
        </div>

        <div id="faq" className="flex flex-col" style={{ gap: 24, maxWidth: 860, width: '100%', margin: '0 auto' }}>
          <SectionHead eyebrow={t('commerce.faq.eyebrow')} heading={t('commerce.faq.heading')} />
          <div className="flex flex-col" style={{ gap: 12 }}>
            {faq.map((item) => (
              <details key={item.q} className="group bg-white" style={{ borderRadius: 12, border: BORDER, padding: '4px 20px' }}>
                <summary className="flex items-center justify-between cursor-pointer list-none" style={{ gap: 16, padding: '14px 0', fontWeight: 700, fontSize: 16, color: INK }}>
                  {item.q}
                  <ChevronDown size={18} aria-hidden="true" className="shrink-0 transition-transform duration-200 group-open:rotate-180" />
                </summary>
                <p className="m-0" style={{ paddingBottom: 16, fontSize: 15, lineHeight: 1.65, color: BODY }}>
                  {item.a}
                </p>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

// Guard: the FAQ and support text say there is no online payment. If payments are switched
// on, that text must be updated in the same change.
if (import.meta.env.DEV && ONLINE_PAYMENTS_ENABLED) {
  console.warn('[commerce] ONLINE_PAYMENTS_ENABLED is on: update commerce.faq / commerce.support text.');
}

export default function ECommerce() {
  const { t } = useLanguage();
  const names = t('businesses.items');
  const lines = t('commerce.businesses.items');
  const businesses = BUSINESSES.map((b, i) => ({ ...b, name: names[i].name, line: lines[i].line, cta: lines[i].cta }));

  const [preset, setPreset] = useState(null); // { key } chosen from a business card
  const formRef = useRef(null);

  // Scroll to the bulk quote form (optionally with a business already chosen).
  const openBulk = useCallback((key) => {
    if (key) setPreset({ key, at: Date.now() });
    document.getElementById('bulk-quote')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => document.getElementById(key ? 'bq-requirement' : 'bq-company')?.focus({ preventScroll: true }), 600);
  }, []);

  useEffect(() => {
    document.title = t('skeleton.pages.ecommerce.pageTitle');
  }, [t]);

  return (
    <>
      <CommerceHero onBulk={() => openBulk()} />
      <ShopByBusiness businesses={businesses} onEnquire={openBulk} />
      <FeaturedProducts />
      <OrderingSteps />
      <BulkQuote businesses={businesses} presetBusiness={preset} formRef={formRef} />
      <SupportAndFaq />
    </>
  );
}
