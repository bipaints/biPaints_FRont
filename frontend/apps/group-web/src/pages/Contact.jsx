/**
 * Contact.jsx — /contact
 *
 * Phone, e-mail and address cards, quick links to each business, and a button to
 * the message form. The form itself is the site-wide one in the footer (#contact),
 * so it is not repeated here. Text: src/locales/en.ts `contactPage.*`.
 */

import React, { useEffect } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Mail, MapPin, Phone } from 'lucide-react';
import { cardUp, fadeUp, fadeUpSmall, staggerContainer, viewportOnce } from '../lib/motion';
import { useLanguage } from '../context/LanguageContext';
import { BUSINESS_ROUTES } from '../data/businessData';

const GOLD = '#c8963e';
const INK = '#0f1f3d';
const BODY = '#20252b';
const BORDER = '1px solid rgba(13,25,48,0.1)';
const GUTTER = 'px-6 sm:px-10 lg:px-35';

const BUSINESS_KEYS = ['paints', 'modular', 'electronics', 'agriculture', 'homeopathy', 'engineering'];

export default function Contact() {
  const { t } = useLanguage();
  const names = t('businesses.items').map((i) => i.name);

  useEffect(() => {
    document.title = t('contactPage.pageTitle');
  }, [t]);

  const cards = [
    { icon: Phone, label: t('contactPage.phone'), value: '+91 72111 68101', href: 'tel:+917211168101' },
    { icon: Mail, label: t('contactPage.email'), value: 'info@bipaints.com', href: 'mailto:info@bipaints.com' },
    { icon: MapPin, label: t('contactPage.address'), value: t('footer.contact.locationValue') },
  ];

  return (
    <>
      <section className="relative overflow-hidden" style={{ background: INK, paddingTop: 'calc(var(--header-height) + 64px)', paddingBottom: 72 }}>
        <div aria-hidden="true" className="absolute inset-0" style={{ background: 'radial-gradient(60% 80% at 90% 10%, rgba(200,150,62,0.18), rgba(200,150,62,0) 70%)' }} />
        <motion.div initial="hidden" animate="visible" variants={staggerContainer(0.12)} className={`relative flex flex-col items-start ${GUTTER}`} style={{ gap: 18 }}>
          <motion.p variants={fadeUpSmall} className="font-inter uppercase m-0" style={{ fontWeight: 700, fontSize: 14, letterSpacing: '3px', color: GOLD }}>
            {t('contactPage.eyebrow')}
          </motion.p>
          <motion.h1 variants={fadeUp} className="m-0 text-[32px] sm:text-[44px]" style={{ fontWeight: 700, lineHeight: 1.15, color: '#ffffff', maxWidth: 760 }}>
            {t('contactPage.title')}
          </motion.h1>
          <motion.p variants={fadeUp} className="m-0" style={{ fontSize: 16, lineHeight: 1.7, color: 'rgba(255,255,255,0.85)', maxWidth: 620 }}>
            {t('contactPage.lead')}
          </motion.p>
          <motion.a variants={fadeUpSmall} href="#contact" className="inline-flex items-center" style={{ gap: 10, background: GOLD, color: INK, padding: 'var(--btn-pad)', borderRadius: 24, fontWeight: 700, fontSize: 14 }}>
            {t('contactPage.formCta')} <ArrowRight size={16} />
          </motion.a>
        </motion.div>
      </section>

      <section className="bg-white" style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)' }}>
        <motion.div initial="hidden" whileInView="visible" viewport={viewportOnce} variants={staggerContainer(0.1)} className={`flex flex-col ${GUTTER}`} style={{ gap: 56 }}>
          <motion.ul variants={staggerContainer(0.08)} className="grid grid-cols-1 md:grid-cols-3 m-0 p-0 list-none" style={{ gap: 24 }}>
            {cards.map(({ icon: Icon, label, value, href }) => {
              const inner = (
                <>
                  <span className="inline-flex items-center justify-center shrink-0" style={{ width: 48, height: 48, borderRadius: 14, background: 'rgba(200,150,62,0.14)' }}>
                    <Icon size={22} color="#8a6a2e" aria-hidden="true" />
                  </span>
                  <span className="flex flex-col" style={{ gap: 4 }}>
                    <span style={{ fontWeight: 700, fontSize: 15, color: INK }}>{label}</span>
                    <span className="notranslate" translate="no" style={{ fontSize: 15, lineHeight: 1.55, color: BODY }}>
                      {value}
                    </span>
                  </span>
                </>
              );
              const box = { gap: 16, padding: 24, borderRadius: 12, border: BORDER, boxShadow: '0px 8px 8px rgba(0,0,0,0.02)' };
              return (
                <motion.li key={label} variants={cardUp}>
                  {href ? (
                    <a href={href} className="flex items-start h-full bg-white hover:border-[#c8963e] transition-colors" style={box}>
                      {inner}
                    </a>
                  ) : (
                    <div className="flex items-start h-full bg-white" style={box}>
                      {inner}
                    </div>
                  )}
                </motion.li>
              );
            })}
          </motion.ul>

          <motion.div variants={fadeUp} className="flex flex-col" style={{ gap: 20 }}>
            <div className="flex flex-col" style={{ gap: 6 }}>
              <h2 className="m-0" style={{ fontWeight: 700, fontSize: 'var(--fs-h2)', color: INK }}>
                {t('contactPage.businessesHeading')}
              </h2>
              <p className="m-0" style={{ fontSize: 'var(--fs-body)', color: '#5b6270' }}>
                {t('contactPage.businessesText')}
              </p>
            </div>
            <ul className="flex flex-wrap m-0 p-0 list-none" style={{ gap: 10 }}>
              {BUSINESS_KEYS.map((key, i) => (
                <li key={key}>
                  <a href={BUSINESS_ROUTES[key]} className="notranslate inline-flex items-center bg-white hover:border-[#c8963e] transition-colors" translate="no" style={{ gap: 8, padding: '10px 16px', borderRadius: 999, border: BORDER, fontWeight: 600, fontSize: 14, color: INK }}>
                    {names[i]} <ArrowRight size={14} aria-hidden="true" />
                  </a>
                </li>
              ))}
              <li>
                <a href="/ecommerce#bulk-quote" className="inline-flex items-center" style={{ gap: 8, padding: '10px 16px', borderRadius: 999, background: INK, fontWeight: 600, fontSize: 14, color: '#ffffff' }}>
                  {t('contactPage.shopCta')} <ArrowRight size={14} aria-hidden="true" />
                </a>
              </li>
            </ul>
          </motion.div>
        </motion.div>
      </section>
    </>
  );
}
