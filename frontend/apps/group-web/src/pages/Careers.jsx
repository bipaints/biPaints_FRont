/**
 * Careers.jsx — /careers
 *
 * 1:1 recreation of https://bipaints.netlify.app/careers
 *
 * Sections (top → bottom):
 *  1. Hero           – career-hero.jpg + left-side gradient + heading + CTA text
 *  2. Life at BI     – 3 icon cards (Grow, Belong, Impact)
 *  3. Open Jobs      – live jobs from the API (components/careers/OpenPositions.tsx)
 *  4. Why BI Group   – 3 icon cards (Diverse roles, Recognition, Culture)
 *
 * Design tokens reused from src/index.css
 * Animation helpers reused from src/lib/motion.js
 */

import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowUp,
  ArrowDown,
  Users,
  Zap,
  Briefcase,
  Award,
  Heart,
} from 'lucide-react';
import {
  fadeUp,
  cardUp,
  staggerContainer,
  viewportOnce,
  EASE_OUT,
} from '../lib/motion';
import { useLanguage } from '../context/LanguageContext';
import OpenPositions from '../components/careers/OpenPositions';
import './careers.css';

// ─────────────────────────────────────────────────────────
// SECTION 1 — HERO
// ─────────────────────────────────────────────────────────
function CareersHero() {
  const { t } = useLanguage();

  return (
    <section
      className="relative w-full overflow-hidden"
      style={{ paddingTop: 'var(--header-height)' }}
    >
      <div className="relative w-full" style={{ height: 'var(--hero-h)' }}>
        {/* Background image */}
        <img
          src="/career-hero.jpg"
          alt={t('careers.heroImageAlt')}
          className="absolute inset-0 w-full h-full object-cover"
          loading="eager"
        />

        {/* Left-to-right gradient overlay */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(90deg, rgba(6,31,64,0.96) 0%, rgba(42,55,70,0.78) 14.4%, rgba(220,223,227,0.34) 100%)',
          }}
        />

        {/* Content — left-aligned, bottom of hero */}
        <div
          className="relative h-full flex flex-col justify-end items-start px-6 sm:px-10 lg:pl-35"
          style={{ gap: 20, paddingTop: 60, paddingBottom: 58 }}
        >
          {/* Eyebrow */}
          <motion.p
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.1 }}
            className="font-inter uppercase m-0"
            style={{
              fontWeight: 700,
              fontSize: 13,
              letterSpacing: '2px',
              color: '#c8963e',
            }}
          >
            {t('careers.heroEyebrow')}
          </motion.p>

          {/* Heading */}
          <motion.h1
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, ease: EASE_OUT, delay: 0.3 }}
            className="m-0"
            style={{
              fontWeight: 700,
              fontSize: 'var(--fs-h1)',
              lineHeight: 1.08,
              color: '#ffffff',
              maxWidth: 700,
            }}
          >
            {t('careers.heroHeading')}
          </motion.h1>

          {/* Description */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.6 }}
            className="m-0"
            style={{
              fontSize: 15,
              lineHeight: 1.7,
              color: 'rgba(255,255,255,0.85)',
              maxWidth: 590,
            }}
          >
            {t('careers.heroDesc')}
          </motion.p>

          {/* Call to action: scrolls smoothly to "Find your next role" */}
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.85 }}
            className="cr-hero-cta"
            onClick={() =>
              document.getElementById('open-positions')?.scrollIntoView({ behavior: 'smooth' })
            }
          >
            {t('careers.heroCta')}
            <ArrowDown size={18} className="cr-hero-cta-arrow" aria-hidden="true" />
          </motion.button>
        </div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 2 — LIFE AT BI GROUP  (3 icon cards)
// ─────────────────────────────────────────────────────────
function LifeAtBi() {
  const { t } = useLanguage();

  const cards = [
    {
      icon: ArrowUp,
      title: t('careers.lifeCard1Title'),
      desc: t('careers.lifeCard1Desc'),
    },
    {
      icon: Users,
      title: t('careers.lifeCard2Title'),
      desc: t('careers.lifeCard2Desc'),
    },
    {
      icon: Zap,
      title: t('careers.lifeCard3Title'),
      desc: t('careers.lifeCard3Desc'),
    },
  ];

  return (
    <section className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <div
        className="flex flex-col items-center px-6 sm:px-10 lg:px-35"
        style={{ gap: 48 }}
      >
        {/* Section header */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={fadeUp}
          className="flex flex-col items-center text-center"
          style={{ gap: 12, maxWidth: 800 }}
        >
          <p
            className="font-inter uppercase m-0"
            style={{
              fontWeight: 700,
              fontSize: 'var(--fs-eyebrow)',
              letterSpacing: '3px',
              color: '#c8963e',
            }}
          >
            {t('careers.lifeEyebrow')}
          </p>
          <h2
            className="m-0"
            style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: '#0f1f3d' }}
          >
            {t('careers.lifeHeading')}
          </h2>
          <p className="m-0" style={{ fontSize: 15, lineHeight: 1.65, color: '#6b7280' }}>
            {t('careers.lifeDesc')}
          </p>
        </motion.div>

        {/* 3-col card grid */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={staggerContainer(0.12)}
          className="grid grid-cols-1 md:grid-cols-3 w-full"
          style={{ gap: 32 }}
        >
          {cards.map((card) => (
            <motion.div
              key={card.title}
              variants={cardUp}
              className="flex flex-col items-start bg-white"
              style={{
                gap: 20,
                padding: 32,
                borderRadius: 8,
                border: '1px solid #e5e7eb',
              }}
            >
              <span
                className="flex items-center justify-center shrink-0"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 8,
                  background: '#edf4f7',
                }}
              >
                <card.icon
                  size={23}
                  strokeWidth={1.75}
                  className="text-[#1a5276]"
                />
              </span>
              <h3
                className="m-0"
                style={{ fontWeight: 700, fontSize: 22, color: '#0f1f3d' }}
              >
                {card.title}
              </h3>
              <p
                className="m-0"
                style={{ fontSize: 13, lineHeight: 1.6, color: '#6b7280' }}
              >
                {card.desc}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// SECTION 3 — OPEN OPPORTUNITIES  ("Find your next role")
// Live jobs from the Careers API, job cards, details drawer and the Apply
// popup. All of it lives in components/careers/OpenPositions.tsx.
// ─────────────────────────────────────────────────────────

// ─────────────────────────────────────────────────────────
// SECTION 4 — WHY BI GROUP  (3 icon cards)
// ─────────────────────────────────────────────────────────
function WhyBiGroup() {
  const { t } = useLanguage();

  const cards = [
    {
      icon: Briefcase,
      title: t('careers.whyCard1Title'),
      desc: t('careers.whyCard1Desc'),
    },
    {
      icon: Award,
      title: t('careers.whyCard2Title'),
      desc: t('careers.whyCard2Desc'),
    },
    {
      icon: Heart,
      title: t('careers.whyCard3Title'),
      desc: t('careers.whyCard3Desc'),
    },
  ];

  return (
    <section className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
      <div
        className="flex flex-col items-center px-6 sm:px-10 lg:px-35"
        style={{ gap: 48 }}
      >
        {/* Section header */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={fadeUp}
          className="flex flex-col items-center text-center"
          style={{ gap: 12, maxWidth: 800 }}
        >
          <p
            className="font-inter uppercase m-0"
            style={{
              fontWeight: 700,
              fontSize: 'var(--fs-eyebrow)',
              letterSpacing: '3px',
              color: '#c8963e',
            }}
          >
            {t('careers.whyEyebrow')}
          </p>
          <h2
            className="m-0"
            style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: '#0f1f3d' }}
          >
            {t('careers.whyHeading')}
          </h2>
          <p className="m-0" style={{ fontSize: 15, lineHeight: 1.65, color: '#6b7280' }}>
            {t('careers.whyDesc')}
          </p>
        </motion.div>

        {/* 3-col card grid */}
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={staggerContainer(0.12)}
          className="grid grid-cols-1 md:grid-cols-3 w-full"
          style={{ gap: 32 }}
        >
          {cards.map((card) => (
            <motion.div
              key={card.title}
              variants={cardUp}
              className="flex flex-col items-start bg-white"
              style={{
                gap: 20,
                padding: 32,
                borderRadius: 8,
                border: '1px solid #e5e7eb',
              }}
            >
              <span
                className="flex items-center justify-center shrink-0"
                style={{
                  width: 48,
                  height: 48,
                  borderRadius: 8,
                  background: '#edf4f7',
                }}
              >
                <card.icon
                  size={23}
                  strokeWidth={1.75}
                  className="text-[#1a5276]"
                />
              </span>
              <h3
                className="m-0"
                style={{ fontWeight: 700, fontSize: 22, color: '#0f1f3d' }}
              >
                {card.title}
              </h3>
              <p
                className="m-0"
                style={{ fontSize: 13, lineHeight: 1.6, color: '#6b7280' }}
              >
                {card.desc}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────
// PAGE EXPORT — Route: /careers
// ─────────────────────────────────────────────────────────
export default function Careers() {
  const { t } = useLanguage();

  useEffect(() => {
    document.title = t('careers.pageTitle');
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, [t]);

  return (
    <div className="w-full bg-white text-[#0f1f3d]">
      <CareersHero />
      <LifeAtBi />
      <OpenPositions />
      <WhyBiGroup />
    </div>
  );
}
