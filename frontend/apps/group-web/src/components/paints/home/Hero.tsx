/**
 * Hero — first screen of the BI Paints store.
 *
 * Left: headline with a brush stroke in the current colour, search, buttons.
 * Right: the animated bucket (lid pops, paint drops in) with floating paint
 * chips around it. Bottom: a flowing wave of liquid paint with drips.
 *
 * Until the visitor picks a colour, the hero slowly cycles through a few
 * shades by itself (not when "reduce motion" is on, and not when the page was
 * opened with ?shade=…). Picking a chip sets the shared shade for the page.
 */

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { ArrowRight, Search } from 'lucide-react';
import NoTranslate from '../../../i18n/NoTranslate';
import { listMemory } from '../shop/listMemory';
import { navigate, SHOP_LIST, goToSection } from '../shop/navigation';
import PaintBucket from '../studio/PaintBucket';
import { LOADING_SHADE, shadeName, type Finish, type Shade } from '../studio/shades';

// Real BI Paints shades shown as chips in the hero (only those in our data are used).
const HERO_CODES = ['RAL 5015', 'IS 538', 'RAL 6018', 'RAL 1003', 'RAL 2004', 'RAL 5012', 'RAL 9005'];

interface Props {
  shades: Shade[]; // our real shades (empty while loading)
  shade: Shade;
  finish: Finish | null;
  pack: number | null;
  language: string;
  autoplay: boolean; // false when the page was opened with ?shade=
  onPick: (s: Shade) => void;
}

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A brush stroke shape, used behind the highlighted word. */
export function BrushStroke({ color, className }: { color: string; className?: string }) {
  return (
    <svg viewBox="0 0 400 60" preserveAspectRatio="none" className={className} aria-hidden="true">
      <path className="ps-paint" style={{ fill: color }}
        d="M6 34 C40 14 90 12 150 16 C220 20 300 10 392 22 C396 30 390 40 380 44 C300 50 230 42 160 48 C100 52 46 56 12 50 C2 46 0 40 6 34 Z" />
      <path d="M30 26 C120 18 240 20 360 24" stroke="#fff" strokeOpacity="0.18" strokeWidth="3" fill="none" />
    </svg>
  );
}

/** Liquid paint flowing along the bottom of the hero, with drips. */
export function PaintWave({ color }: { color: string }) {
  const wave = 'M0 30 C150 0 300 60 450 30 C600 0 750 60 900 30 C1050 0 1200 60 1350 30 C1500 0 1650 60 1800 30 C1950 0 2100 60 2250 30 C2400 0 2550 60 2700 30 L2700 90 L0 90 Z';
  return (
    <div className="hm-wave" aria-hidden="true">
      <svg viewBox="0 0 1350 90" preserveAspectRatio="none" className="hm-wave-back">
        <path className="ps-paint" d={wave} style={{ fill: color, opacity: 0.45 }} />
      </svg>
      <svg viewBox="0 0 1350 90" preserveAspectRatio="none" className="hm-wave-front">
        <path className="ps-paint" d={wave} style={{ fill: color }} />
      </svg>
      {[12, 31, 58, 77, 91].map((left, i) => (
        <span key={left} className="hm-drip" style={{ left: `${left}%`, backgroundColor: color, animationDelay: `${i * 0.9}s` }} />
      ))}
    </div>
  );
}

export default function Hero({ shades, shade, finish, pack, language, autoplay, onPick }: Props) {
  const heroShades = useMemo(
    () => HERO_CODES.map((c) => shades.find((s) => s.code === c)).filter((s): s is Shade => Boolean(s)),
    [shades],
  );
  const [demo, setDemo] = useState<Shade | null>(autoplay ? LOADING_SHADE : null);
  const [query, setQuery] = useState('');
  const shown = demo ?? shade;
  const name = shadeName(shown, language);

  // Cycle colours until the visitor chooses one (pauses when the tab is hidden).
  useEffect(() => {
    if (!demo || reduced() || heroShades.length < 2) return;
    const t = window.setInterval(() => {
      if (document.hidden) return;
      setDemo((d) => {
        if (!d) return d;
        const i = heroShades.findIndex((s) => s.code === d.code);
        return heroShades[(i + 1) % heroShades.length]!;
      });
    }, 3600);
    return () => window.clearInterval(t);
  }, [demo, heroShades]);

  const pick = (s: Shade) => {
    setDemo(null);
    onPick(s);
  };

  function search(e: FormEvent) {
    e.preventDefault();
    Object.assign(listMemory, { query: query.trim(), category: '', focusSearch: !query.trim() });
    navigate(SHOP_LIST);
  }

  return (
    <section className="hm-hero" style={{ ['--hero' as string]: shown.hex }} aria-labelledby="hm-title">
      <div className="hm-hero-glow" aria-hidden="true" />
      <div className="hm-hero-spot" aria-hidden="true" />
      <div className="ps-wrap hm-hero-grid">
        <div className="hm-hero-text">
          <p className="ps-eyebrow">BI Paints</p>
          <h1 id="hm-title">
            Find your{' '}
            <span className="hm-highlight">
              <BrushStroke color={shown.hex} className="hm-stroke" />
              <span className="hm-highlight-word">colour</span>
            </span>
            . Paint it with BI&nbsp;Paints.
          </h1>
          <p className="hm-lead">
            Pick a shade and watch it fill the bucket and roll onto a wall. Then order enamels, epoxy and PU coatings,
            primers and thinners made by BI Paints.
          </p>

          <form className="hm-search" role="search" onSubmit={search}>
            <label className="ps-sr" htmlFor="hm-q">Search products and colours</label>
            <Search size={18} aria-hidden="true" />
            <input id="hm-q" type="search" value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search a product, colour or RAL code" />
            <button type="submit" className="ps-btn ps-btn-primary">Search</button>
          </form>

          <div className="hm-cta">
            <button type="button" className="ps-btn ps-btn-primary" onClick={() => goToSection('#studio')}>
              Try the colour visualiser <ArrowRight size={18} aria-hidden="true" />
            </button>
            <button type="button" className="ps-btn hm-btn-light" onClick={() => navigate(SHOP_LIST)}>
              Shop products
            </button>
          </div>
        </div>

        <div className="hm-hero-visual">
          <PaintBucket className="hm-bucket" shade={shown} displayName={name} finish={finish} pack={pack} />
          <ul className="hm-chips" aria-label="Try a colour">
            {heroShades.slice(0, 5).map((s, i) => (
              <li key={s.code} className={`hm-chip hm-chip-${i}`}>
                <button type="button" onClick={() => pick(s)} aria-pressed={shown.code === s.code}
                  aria-label={`${shadeName(s, language)}, shade code ${s.code}`}>
                  <span className="hm-chip-swatch" style={{ backgroundColor: s.hex }} />
                  <NoTranslate className="hm-chip-name">{shadeName(s, language)}</NoTranslate>
                </button>
              </li>
            ))}
          </ul>
          <p className="hm-now" aria-live="polite">
            <span className="ps-dot" style={{ backgroundColor: shown.hex }} aria-hidden="true" />
            <NoTranslate as="strong">{name}</NoTranslate> <NoTranslate className="ps-code">{shown.code}</NoTranslate>
          </p>
        </div>
      </div>
      <PaintWave color={shown.hex} />
    </section>
  );
}
