/**
 * Businesses.jsx — /products (also reachable at /businesses)
 *
 * Classic business page (Dec 2026). Same structure and components as the rest of the
 * site: BI Foundation (hero, purpose, focus cards, featured, closing) and the Home
 * "Our Businesses" cards.
 *
 *  1. Hero            – full photo, eyebrow, title, text, gold CTA (header + 578px, like every page)
 *  2. Introduction    – text with gold bar + photo, two columns (Foundation "Our Purpose")
 *  3. Our businesses  – six cards: photo, name, one line, arrow (Home card style)   (#business-verticals)
 *  4. BI Paints       – visual / text split (Foundation "Featured"); the visual is an animated
 *                       room where a roller paints real BI Paints shades        (#business-paints)
 *  5. How it works    – three numbered cards (Foundation "Where We Focus")
 *  6. Closing CTA     – dark photo banner (Foundation closing)
 *
 * The global <Header /> and <Footer /> (and the contact form, #contact) are rendered by App.tsx.
 * Text lives in src/locales/en.ts (businesses.*); items are paired by index with BUSINESSES.
 *
 * Images: /public/businesses/* — the BI Paints photos are company assets. The photos of the
 * other five businesses were generated with Figma AI (Dec 2026) as illustrative visuals of
 * each industry; they are not photos of BI Group facilities or people.
 */

import React, { useEffect, useRef, useState } from 'react';
import { motion, useInView } from 'framer-motion';
import { ArrowRight, ChevronDown, Cog, Cpu, Leaf, MessageCircle, PackageCheck, Paintbrush, Search, Sofa, Sprout } from 'lucide-react';
import { TypingReveal, passThroughVariants } from '../components/TypingReveal';
import {
  EASE_OUT,
  cardUp,
  fadeUp,
  fadeUpSmall,
  hoverLiftCard,
  hoverScaleButton,
  hoverTransition,
  staggerContainer,
  tapScaleButton,
  viewportOnce,
} from '../lib/motion';
import { useLanguage } from '../context/LanguageContext';
import { BUSINESS_ROUTES } from '../data/businessData';
// The Paints page's own animated room (a roller paints the walls in the chosen shade)
import AnimatedRoom from '../components/paints/studio/AnimatedRoom';
import '../components/paints/studio/studio.css';

const GOLD = '#c8963e';
const INK = '#0f1f3d';
const BODY = '#20252b';
const BORDER = '1px solid rgba(13,25,48,0.1)';
const GUTTER = 'px-6 sm:px-10 lg:px-35';

// ─────────────────────────────────────────────────────────
// BUSINESS CONFIG (text: businesses.items in src/locales/en.ts, same order)
// ─────────────────────────────────────────────────────────
const BUSINESSES = [
  { slug: 'paints', icon: Paintbrush, href: BUSINESS_ROUTES.paints, image: '/businesses/paints-feature-bi-paints-range.jpg', alt: 'featureAlt' },
  { slug: 'modular', icon: Sofa, href: BUSINESS_ROUTES.modular, image: '/businesses/modular-hero.jpg', alt: 'tileAlt' },
  { slug: 'electronics', icon: Cpu, href: BUSINESS_ROUTES.electronics, image: '/businesses/electronics-panel.jpg', alt: 'featureAlt' },
  { slug: 'agriculture', icon: Sprout, href: BUSINESS_ROUTES.agriculture, image: '/businesses/agriculture-hero.jpg', alt: 'tileAlt' },
  { slug: 'homeopathic', icon: Leaf, href: BUSINESS_ROUTES.homeopathy, image: '/businesses/homeopathic-hero.jpg', alt: 'tileAlt' },
  { slug: 'engineering', icon: Cog, href: BUSINESS_ROUTES.engineering, image: '/businesses/engineering-hero.jpg', alt: 'tileAlt' },
];

// Real BI Paints shades (same names / codes / hex as the shop, GET /api/shades)
const PAINT_SWATCHES = [
  { name: 'Sky Blue', code: 'RAL 5015', hex: '#2874B2' },
  { name: 'Signal Yellow', code: 'RAL 1003', hex: '#F9A800' },
  { name: 'Post Office Red', code: 'IS 538', hex: '#C0282D' },
  { name: 'Yellow Green', code: 'RAL 6018', hex: '#48A43F' },
  { name: 'Pure Orange', code: 'RAL 2004', hex: '#E75B12' },
];
const SHADE_MS = 3400;

const STEP_ICONS = [Search, MessageCircle, PackageCheck];

function useBusinesses() {
  const { t } = useLanguage();
  const items = t('businesses.items');
  return BUSINESSES.map((b, i) => ({ ...b, ...items[i], imageAlt: items[i][b.alt] }));
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const update = () => setReduced(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  return reduced;
}

// Shared heading reveal (same as BiFoundation)
function RevealHeading({ as = 'h2', text, style, className }) {
  const Tag = motion[as];
  return (
    <Tag variants={passThroughVariants} style={style} className={className}>
      <TypingReveal text={text} split="word" charDelay={0.04} charDuration={0.4} baseDelay={0} />
    </Tag>
  );
}

function Eyebrow({ children }) {
  return (
    <p className="font-inter uppercase m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-eyebrow)', letterSpacing: '2px', color: GOLD }}>
      {children}
    </p>
  );
}

function GoldButton({ href, children }) {
  return (
    <motion.div className="inline-flex" whileHover={{ ...hoverScaleButton, transition: hoverTransition }} whileTap={{ ...tapScaleButton, transition: hoverTransition }}>
      <a href={href} className="inline-flex items-center" style={{ gap: 10, background: GOLD, padding: 'var(--btn-pad)', borderRadius: 24 }}>
        <span className="font-inter" style={{ fontWeight: 700, fontSize: 14, letterSpacing: '1px', color: '#ffffff' }}>
          {children}
        </span>
        <ArrowRight size={16} color="#ffffff" />
      </a>
    </motion.div>
  );
}

function OutlineButton({ href, children, light = false }) {
  const color = light ? '#ffffff' : '#1b1b2f';
  return (
    <motion.div className="inline-flex" whileHover={{ ...hoverScaleButton, transition: hoverTransition }} whileTap={{ ...tapScaleButton, transition: hoverTransition }}>
      <a
        href={href}
        className="inline-flex items-center rounded-full"
        style={{ gap: 10, padding: 'var(--btn-pad)', border: `1.5px solid ${light ? 'rgba(255,255,255,0.7)' : '#1b1b2f'}` }}
      >
        <span style={{ fontWeight: 600, fontSize: 15, color }}>{children}</span>
      </a>
    </motion.div>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 1 — HERO (same pattern as BI Foundation / Sustainability / Careers)
// ─────────────────────────────────────────────────────────
function BusinessesHero() {
  const { t } = useLanguage();
  return (
    <section
      className="relative w-full overflow-hidden flex flex-col justify-center"
      style={{ paddingTop: 'var(--header-height)', minHeight: 'calc(var(--hero-h) + var(--header-height))' }}
    >
      <img
        src="/businesses/businesses-hero-daylight-office.jpg"
        alt={t('businesses.hero.imageAlt')}
        className="absolute inset-0 w-full h-full object-cover"
        style={{ objectPosition: '70% center' }}
        loading="eager"
        fetchPriority="high"
      />
      <div
        className="absolute inset-0"
        style={{ background: 'linear-gradient(90deg, rgba(15,31,61,0.88) 0%, rgba(15,31,61,0.65) 45%, rgba(15,31,61,0.25) 100%)' }}
      />

      <motion.div
        initial="hidden"
        animate="visible"
        variants={staggerContainer(0.15)}
        className={`relative flex flex-col items-start ${GUTTER}`}
        style={{ gap: 24 }}
      >
        <motion.p variants={fadeUpSmall} className="font-inter uppercase m-0" style={{ fontWeight: 700, fontSize: 14, letterSpacing: '3px', color: GOLD }}>
          {t('businesses.hero.eyebrow')}
        </motion.p>
        <motion.h1
          variants={passThroughVariants}
          className="text-[34px] sm:text-[48px] m-0"
          style={{ fontWeight: 700, lineHeight: 1.2, color: '#ffffff', maxWidth: 800 }}
        >
          <TypingReveal text={t('businesses.hero.title')} split="word" charDelay={0.05} charDuration={0.5} baseDelay={0.15} />
        </motion.h1>
        <motion.p variants={fadeUp} className="font-serif italic m-0 text-[18px] sm:text-[20px]" style={{ color: GOLD }}>
          {t('businesses.hero.subtitle')}
        </motion.p>
        <motion.p variants={fadeUp} className="m-0" style={{ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: 'rgba(255,255,255,0.85)', maxWidth: 620 }}>
          {t('businesses.hero.description')}
        </motion.p>
        <motion.div variants={fadeUpSmall} className="flex flex-wrap" style={{ gap: 14 }}>
          <GoldButton href="#business-verticals">{t('businesses.hero.cta')}</GoldButton>
          <OutlineButton href="#contact" light>
            {t('businesses.hero.secondaryCta')}
          </OutlineButton>
        </motion.div>
      </motion.div>

      {/* Scroll hint */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1, y: [0, 6, 0] }}
        transition={{ opacity: { duration: 0.6, delay: 0.8 }, y: { duration: 1.8, repeat: Infinity, ease: 'easeInOut', delay: 0.8 } }}
        className="absolute bottom-6 left-1/2 -translate-x-1/2"
        aria-hidden="true"
      >
        <ChevronDown size={20} color="#ffffff" />
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 2 — INTRODUCTION (Foundation "Our Purpose": text + photo)
// ─────────────────────────────────────────────────────────
function BusinessesIntro({ paints }) {
  const { t } = useLanguage();
  return (
    <section className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={viewportOnce}
        variants={staggerContainer(0.15)}
        className={`flex flex-col lg:flex-row items-center ${GUTTER}`}
        style={{ gap: 64 }}
      >
        <motion.div variants={fadeUp} className="flex flex-1 flex-col items-start" style={{ gap: 24 }}>
          <Eyebrow>{t('businesses.intro.eyebrow')}</Eyebrow>
          <div className="flex items-center" style={{ gap: 16 }}>
            <span className="shrink-0" style={{ width: 4, height: 40, borderRadius: 2, background: GOLD }} />
            <RevealHeading text={t('businesses.intro.heading')} className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: INK }} />
          </div>
          <p className="m-0" style={{ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: BODY }}>
            {t('businesses.intro.description')}
          </p>
          <p className="m-0" style={{ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: BODY }}>
            {t('businesses.vision.description')}
          </p>
        </motion.div>

        <motion.div variants={fadeUp} className="relative w-full lg:flex-1 overflow-hidden" style={{ height: 380, borderRadius: 16 }}>
          <img
            src="/businesses/paints-tile-warehouse.jpg"
            alt={paints.tileAlt}
            className="absolute inset-0 w-full h-full object-cover"
            style={{ objectPosition: 'center 60%' }}
            loading="lazy"
          />
        </motion.div>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 3 — OUR BUSINESSES (Home "Our Businesses" card style)      (#business-verticals)
// ─────────────────────────────────────────────────────────
function BusinessCard({ business }) {
  return (
    <motion.div variants={cardUp} whileHover={hoverLiftCard}>
      <a
        href={business.href}
        className="group flex flex-col h-full overflow-hidden bg-white cursor-pointer"
        style={{ border: '1px solid #eaeaea', borderRadius: 12, boxShadow: '0px 4px 12px rgba(15,31,61,0.05)' }}
      >
        <div className="relative w-full overflow-hidden" style={{ height: 240 }}>
          <img
            src={business.image}
            alt={business.imageAlt}
            loading="lazy"
            className="absolute inset-0 w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        </div>
        <div className="flex flex-col items-start bg-white flex-1" style={{ gap: 10, padding: 20 }}>
          <span className="font-inter uppercase" style={{ fontWeight: 700, fontSize: 11, letterSpacing: '1.5px', color: GOLD }}>
            {business.industry}
          </span>
          <div className="flex items-center justify-between w-full">
            <h3 className="m-0" style={{ fontWeight: 700, fontSize: 18, fontFamily: 'var(--font-serif)', color: INK }}>
              {business.name}
            </h3>
            <ArrowRight size={16} className="shrink-0 text-brand transition-transform duration-300 group-hover:translate-x-1" />
          </div>
          <p className="m-0" style={{ fontWeight: 400, fontSize: 13, lineHeight: 1.5, color: '#666' }}>
            {business.summary}
          </p>
        </div>
      </a>
    </motion.div>
  );
}

function BusinessGrid({ businesses }) {
  const { t } = useLanguage();
  return (
    <section
      id="business-verticals"
      style={{ background: '#f9fafb', borderTop: BORDER, borderBottom: BORDER, paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}
    >
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.1 }}
        variants={staggerContainer(0.15)}
        className={`flex flex-col items-center ${GUTTER}`}
        style={{ gap: 48 }}
      >
        <motion.div variants={fadeUp} className="flex flex-col items-center text-center" style={{ gap: 12, maxWidth: 760 }}>
          <Eyebrow>{t('businesses.grid.eyebrow')}</Eyebrow>
          <RevealHeading text={t('businesses.grid.heading')} className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: INK }} />
          <p className="m-0" style={{ fontSize: 'var(--fs-body)', color: '#6b7280' }}>
            {t('businesses.grid.description')}
          </p>
        </motion.div>

        <motion.div variants={staggerContainer(0.08)} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 w-full" style={{ gap: 24 }}>
          {businesses.map((b) => (
            <BusinessCard key={b.slug} business={b} />
          ))}
        </motion.div>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 4 — BI PAINTS FEATURE (Foundation "Featured": visual + text)      (#business-paints)
// The visual is the Paints page's animated room: a roller paints real BI Paints shades.
// ─────────────────────────────────────────────────────────
function PaintsFeature({ business }) {
  const { t } = useLanguage();
  const reduced = usePrefersReducedMotion();
  const ref = useRef(null);
  const inView = useInView(ref, { amount: 0.3 });
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState(false);

  useEffect(() => {
    if (reduced || picked || !inView) return undefined;
    const id = setInterval(() => {
      if (!document.hidden) setIdx((i) => (i + 1) % PAINT_SWATCHES.length);
    }, SHADE_MS);
    return () => clearInterval(id);
  }, [reduced, picked, inView]);

  const swatch = PAINT_SWATCHES[idx];

  return (
    <section ref={ref} id="business-paints" className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={viewportOnce}
        variants={staggerContainer(0.15)}
        className={`flex flex-col-reverse lg:flex-row items-center ${GUTTER}`}
        style={{ gap: 64 }}
      >
        {/* Animated room */}
        <motion.div variants={fadeUp} className="relative w-full lg:flex-1">
          <div className="relative overflow-hidden" style={{ height: 420, borderRadius: 16, background: '#f4f1ea' }}>
            <AnimatedRoom className="absolute inset-0 w-full h-full" hex={swatch.hex} displayName={swatch.name} finish="Satin" scene="living" mode="all" fit="cover" />
            <span
              className="absolute inline-flex items-center"
              aria-live="polite"
              style={{ left: 16, top: 16, gap: 8, padding: '8px 14px 8px 8px', borderRadius: 999, background: 'rgba(255,255,255,0.95)', boxShadow: '0 8px 20px -10px rgba(0,0,0,0.35)' }}
            >
              <span style={{ width: 20, height: 20, borderRadius: 999, background: swatch.hex, transition: 'background-color 500ms ease' }} />
              <span style={{ fontWeight: 700, fontSize: 13, color: INK }}>
                {swatch.name} <span style={{ fontWeight: 600, color: '#6b7280' }}>· {swatch.code}</span>
              </span>
            </span>
          </div>
          {/* Pick a shade */}
          <div role="group" aria-label={t('businesses.paintsFeature.pickLabel')} className="flex items-center justify-center" style={{ gap: 10, marginTop: 16 }}>
            {PAINT_SWATCHES.map((s, i) => (
              <button
                key={s.code}
                type="button"
                onClick={() => {
                  setIdx(i);
                  setPicked(true);
                }}
                aria-label={`${s.name}, ${s.code}`}
                aria-pressed={i === idx}
                className="cursor-pointer transition-transform duration-200 hover:scale-110"
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 999,
                  border: 0,
                  background: s.hex,
                  boxShadow: i === idx ? `0 0 0 2px #ffffff, 0 0 0 4px ${s.hex}` : 'none',
                }}
              />
            ))}
          </div>
        </motion.div>

        {/* Text */}
        <motion.div variants={fadeUp} className="flex flex-1 flex-col items-start" style={{ gap: 24 }}>
          <Eyebrow>{t('businesses.paintsFeature.eyebrow')}</Eyebrow>
          <RevealHeading text={t('businesses.paintsFeature.heading')} className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: INK }} />
          <p className="m-0" style={{ fontSize: 'var(--fs-body)', lineHeight: 'var(--lh-body)', color: BODY }}>
            {business.description}
          </p>
          <ul className="m-0 p-0 list-none flex flex-col" style={{ gap: 10 }}>
            {(business.highlights || []).map((h) => (
              <li key={h} className="flex items-center" style={{ gap: 10, fontSize: 'var(--fs-body)', color: INK }}>
                <span style={{ width: 6, height: 6, borderRadius: 999, background: GOLD }} />
                {h}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap" style={{ gap: 14 }}>
            <GoldButton href="/products/paints/shop">{t('businesses.paintsFeature.ctaShop')}</GoldButton>
            <OutlineButton href="/products/paints#studio">{t('businesses.paintsFeature.ctaVisualiser')}</OutlineButton>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 5 — HOW IT WORKS (Foundation "Where We Focus" cards)
// ─────────────────────────────────────────────────────────
function HowItWorks() {
  const { t } = useLanguage();
  const steps = t('businesses.steps.items');
  return (
    <section style={{ background: '#f9fafb', borderTop: BORDER, borderBottom: BORDER, paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={viewportOnce}
        variants={staggerContainer(0.15)}
        className={`flex flex-col items-center ${GUTTER}`}
        style={{ gap: 48 }}
      >
        <motion.div variants={fadeUp} className="flex flex-col items-center text-center" style={{ gap: 12, maxWidth: 700 }}>
          <Eyebrow>{t('businesses.steps.eyebrow')}</Eyebrow>
          <RevealHeading text={t('businesses.steps.heading')} className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: INK }} />
        </motion.div>

        <motion.div variants={staggerContainer(0.1)} className="grid grid-cols-1 md:grid-cols-3 w-full" style={{ gap: 32 }}>
          {steps.map((s, i) => {
            const Icon = STEP_ICONS[i % STEP_ICONS.length];
            return (
              <motion.div
                key={s.title}
                variants={cardUp}
                className="flex flex-col items-start bg-white"
                style={{ gap: 24, padding: 32, borderRadius: 12, border: BORDER, boxShadow: '0px 8px 8px rgba(0,0,0,0.02)' }}
              >
                <div className="flex items-center justify-between w-full">
                  <span style={{ fontWeight: 800, fontSize: 32, color: 'rgba(200,150,62,0.3)' }}>{String(i + 1).padStart(2, '0')}</span>
                  <Icon size={24} className="text-[#c8963e]" strokeWidth={1.75} />
                </div>
                <div className="flex flex-col items-start" style={{ gap: 8 }}>
                  <h3 className="m-0" style={{ fontWeight: 700, fontSize: 20, color: INK }}>
                    {s.title}
                  </h3>
                  <p className="m-0" style={{ fontSize: 14, lineHeight: 1.5, color: BODY }}>
                    {s.text}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </motion.div>
      </motion.div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 6 — CLOSING CTA (Foundation closing banner)
// ─────────────────────────────────────────────────────────
function BusinessesClosingCta() {
  const { t } = useLanguage();
  return (
    <section className="relative overflow-hidden" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <motion.div
        initial={{ scale: 1.1 }}
        whileInView={{ scale: 1 }}
        viewport={viewportOnce}
        transition={{ duration: 1.4, ease: EASE_OUT }}
        className="absolute inset-0"
      >
        <img src="/businesses/businesses-cta-horizon.jpg" alt="" className="absolute inset-0 w-full h-full object-cover" style={{ objectPosition: 'center 60%' }} loading="lazy" />
      </motion.div>
      <div className="absolute inset-0" style={{ background: 'linear-gradient(180deg, rgba(10,10,26,0.65) 0%, #0f1f3d 100%)' }} />

      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={viewportOnce}
        variants={staggerContainer(0.15)}
        className={`relative flex flex-col items-center text-center ${GUTTER}`}
        style={{ gap: 28 }}
      >
        <RevealHeading text={t('businesses.closing.heading')} className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: '#ffffff' }} />
        <motion.p variants={fadeUp} className="m-0" style={{ fontSize: 16, lineHeight: 1.6, color: 'rgba(255,255,255,0.8)', maxWidth: 640 }}>
          {t('businesses.closing.description')}
        </motion.p>
        <motion.div variants={fadeUpSmall} className="flex flex-wrap justify-center" style={{ gap: 14 }}>
          <GoldButton href="#business-verticals">{t('businesses.closing.cta')}</GoldButton>
          <OutlineButton href="#contact" light>
            {t('businesses.closing.secondaryCta')}
          </OutlineButton>
        </motion.div>
      </motion.div>
    </section>
  );
}

export default function Businesses() {
  const { t } = useLanguage();
  const businesses = useBusinesses();

  useEffect(() => {
    document.title = t('businesses.pageTitle');
  }, [t]);

  return (
    <>
      <BusinessesHero />
      <BusinessesIntro paints={businesses[0]} />
      <BusinessGrid businesses={businesses} />
      <PaintsFeature business={businesses[0]} />
      <HowItWorks />
      <BusinessesClosingCta />
    </>
  );
}
