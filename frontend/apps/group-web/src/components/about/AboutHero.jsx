import React from 'react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * AboutHero Component
 * Full-width hero section matching bipaints.netlify.app/about
 * 
 * Features:
 * - Height: 566px on desktop (responsive on tablet/mobile)
 * - Background Image: /about-hero-2.jpg with dark contrast overlay (rgba(0,0,0,0.15))
 * - Heading: "About BI Group" centered in PT Serif font (48px)
 */
function AboutHero() {
  const { t } = useLanguage();
  return (
    <section className="font-inter" style={{ paddingTop: "var(--header-height)" }}>
      <div className="relative w-full overflow-hidden" style={{ height: "var(--hero-h)" }}>
        {/* Background Image Container */}
        <div className="absolute inset-0">
          <img
            src="/about-hero-2.jpg"
            alt={t('about.hero.imageAlt')}
            className="w-full h-full object-cover object-center"
            loading="eager"
          />
          {/* Subtle dark overlay for optimal text contrast */}
          <div
            className="absolute inset-0"
            style={{ background: 'rgba(0, 0, 0, 0.15)' }}
          />
        </div>

        {/* Hero Title */}
        <h1
          className="relative h-full flex items-center justify-center text-center font-serif ui-h1 font-bold text-white tracking-wide drop-shadow-sm px-4"
          style={{ lineHeight: 1.1 }}
        >
          {t('about.hero.title')}
        </h1>
      </div>
    </section>
  );
}

export default AboutHero;
