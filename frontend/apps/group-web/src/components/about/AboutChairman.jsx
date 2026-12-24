import React from 'react';
import { Quote } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';

/**
 * AboutChairman Component
 * Chairman's message, inspirational quote, and founder portrait
 * Matching bipaints.netlify.app/about (Section 3)
 */
function AboutChairman() {
  const { t } = useLanguage();
  return (
    <section className="bg-[#f9fafb] ui-section scroll-mt-14">
      <div className="ui-container flex flex-col-reverse lg:flex-row items-center gap-6 lg:gap-12">
        
        {/* Left Column: Quote & Founder Meta */}
        <div className="flex flex-col items-start flex-1 space-y-3 sm:space-y-4">
          <div>
            <Quote size={32} className="text-[#d97706]" strokeWidth={1.5} />
          </div>

          <p
            className="font-serif font-medium ui-body text-[#1b1b2f] m-0"
          >
            {t('about.chairman.quote')}
          </p>

          <div className="flex flex-col gap-0.5 pt-0.5">
            <span className="font-bold text-base text-[#1b1b2f]">
              {t('about.chairman.name')}
            </span>
            <span className="font-inter uppercase font-semibold text-xs tracking-[1px] text-[#d97706]">
              {t('about.chairman.role')}
            </span>
          </div>
        </div>

        {/* Right Column: Founder Portrait */}
        <div className="relative w-full shrink-0 overflow-hidden max-w-[280px] h-[240px] sm:h-[280px] rounded-2xl border border-[#ede8df] shadow-md">
          <img
            src="/about-chairman.jpg"
            alt={t('about.chairman.imageAlt')}
            loading="lazy"
            className="w-full h-full object-cover object-top"
          />
        </div>

      </div>
    </section>
  );
}

export default AboutChairman;
