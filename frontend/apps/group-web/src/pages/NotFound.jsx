/**
 * NotFound.jsx — shown for any address the site does not have (a "404" page),
 * and for the legal pages that are not written yet (`legalKey` prop).
 * Both are marked noindex in src/lib/seo.ts.
 */

import React, { useEffect } from 'react';
import { useLanguage } from '../context/LanguageContext';

const GOLD = '#c8963e';
const INK = '#0f1f3d';

/** @param {{ legalKey?: 'privacy' | 'accessibility' | 'cookies' | 'humanRights' | null }} props */
export default function NotFound({ legalKey = null }) {
  const { t } = useLanguage();
  const title = legalKey ? t(`legalPending.${legalKey}`) : t('notFound.title');
  const text = legalKey ? t('legalPending.text') : t('notFound.text');

  useEffect(() => {
    document.title = legalKey ? `${title} – BI Group` : t('notFound.pageTitle');
  }, [legalKey, title, t]);

  const btn = { padding: 'var(--btn-pad)', borderRadius: 24, fontWeight: 700, fontSize: 14 };
  return (
    <section className="flex flex-col items-center justify-center text-center px-6" style={{ minHeight: '70vh', paddingTop: 'calc(var(--header-height) + 64px)', paddingBottom: 80, gap: 18 }}>
      {!legalKey && (
        <p className="font-inter m-0" aria-hidden="true" style={{ fontWeight: 800, fontSize: 72, lineHeight: 1, color: '#a87a2c' }}>
          404
        </p>
      )}
      <h1 className="m-0 text-[30px] sm:text-[40px]" style={{ fontWeight: 700, color: INK }}>
        {title}
      </h1>
      <p className="m-0" style={{ fontSize: 16, lineHeight: 1.7, color: '#4b5563', maxWidth: 560 }}>
        {text}
      </p>
      <div className="flex flex-wrap justify-center" style={{ gap: 12, marginTop: 8 }}>
        <a href="/" style={{ ...btn, background: GOLD, color: INK }}>
          {legalKey ? t('legalPending.home') : t('notFound.home')}
        </a>
        {legalKey ? (
          <a href="mailto:info@bipaints.com" style={{ ...btn, border: `1.5px solid ${INK}`, color: INK }}>
            {t('legalPending.contact')}
          </a>
        ) : (
          <>
            <a href="/ecommerce" style={{ ...btn, border: `1.5px solid ${INK}`, color: INK }}>
              {t('notFound.shop')}
            </a>
            <a href="/contact" style={{ ...btn, border: `1.5px solid ${INK}`, color: INK }}>
              {t('notFound.contact')}
            </a>
          </>
        )}
      </div>
    </section>
  );
}
