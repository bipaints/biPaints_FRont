/**
 * PaintsLanding — the BI Paints home, /products/paints
 *
 *   1. Hero (navy): animated bucket, flowing paint, search
 *   2. Colour visualiser: choose a colour -> "Do we have it?" (real shades only)
 *   3. Our range        4. Featured products     5. Paint calculator
 *   6. How to order     7. FAQ + contact
 *
 * The chosen colour + filters live HERE. The address keeps the colour so it
 * can be shared: ?shade=RAL%205015 (our shade) or ?hex=2E79B4 (custom colour).
 * The enquiry form is NOT a separate section any more: it appears inside the
 * visualiser only when we have no suitable match.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { ChevronDown, MapPin, Phone } from 'lucide-react';
import { getProducts } from '../../../api/catalog';
import { getRealShades } from '../../../api/colour';
import { useLanguage } from '../../../context/LanguageContext';
import Hero from '../home/Hero';
import { CategoryTiles, FeaturedProducts, HowToOrder, SectionHead } from '../home/StoreSections';
import '../home/home.css';
import { linkTo, SHOP_LIST } from '../shop/navigation';
import { CONTACT, FAQ, SCREEN_NOTE, WHY_FACTS } from './content';
import PaintCalculator from './PaintCalculator';
import ShadeStudio from './ShadeStudio';
import type { PickerMode, VisualiserFilters } from './ShadePicker';
import { customShade, fromRealShade, LOADING_SHADE, shadeName, type Shade } from './shades';
import './studio.css';
import './visualiser.css';

const HEX_RE = /^#?([0-9a-fA-F]{6})$/;

function readUrl(): { code: string | null; hex: string | null } {
  const p = new URLSearchParams(window.location.search);
  const hex = p.get('hex');
  return { code: p.get('shade'), hex: hex && HEX_RE.test(hex) ? `#${hex.replace('#', '').toUpperCase()}` : null };
}

export default function PaintsLanding() {
  const { language } = useLanguage();
  const lang = language ?? 'en';
  const [fromUrl] = useState(readUrl);
  const [shades, setShades] = useState<Shade[]>([]);
  const [shadesState, setShadesState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [shadesAttempt, setShadesAttempt] = useState(0);
  const [selected, setSelected] = useState<Shade>(() => (fromUrl.hex ? customShade(fromUrl.hex) : LOADING_SHADE));
  const [mode, setMode] = useState<PickerMode>(fromUrl.hex ? 'custom' : 'ours');
  const [filters, setFilters] = useState<VisualiserFilters>({ surface: null, finish: null, pack: null });
  const [packOptions, setPackOptions] = useState<number[]>([]);
  const touched = useRef(Boolean(fromUrl.code || fromUrl.hex)); // has a colour been chosen / shared?

  // Our real shades (the only shades the visualiser offers).
  useEffect(() => {
    const c = new AbortController();
    setShadesState('loading');
    getRealShades(c.signal)
      .then((list) => {
        const real = list.map(fromRealShade);
        setShades(real);
        setShadesState('ready');
        // Open the shade from a shared link, else keep / pick the default real shade.
        if (fromUrl.code && !fromUrl.hex) {
          const key = fromUrl.code.replace(/\s+/g, '').toUpperCase();
          const found = real.find((s) => s.code.replace(/\s+/g, '').toUpperCase() === key);
          if (found) setSelected(found);
        } else if (!fromUrl.hex) {
          setSelected((cur) => real.find((s) => s.code === cur.code) ?? real[0] ?? cur);
        }
      })
      .catch(() => !c.signal.aborted && setShadesState('error'));
    return () => c.abort();
  }, [shadesAttempt, fromUrl]);

  // Real pack sizes for the filter (from our products).
  useEffect(() => {
    const c = new AbortController();
    getProducts('', c.signal)
      .then((ps) => setPackOptions([...new Set(ps.flatMap((p) => p.pack_sizes))].sort((a, b) => a - b)))
      .catch(() => setPackOptions([]));
    return () => c.abort();
  }, []);

  const selectShade = useCallback((s: Shade) => {
    touched.current = true;
    setSelected(s);
  }, [touched]);
  const selectCustom = useCallback((hex: string) => {
    touched.current = true;
    setSelected(customShade(hex));
  }, [touched]);

  // Keep the colour in the address bar once the visitor has chosen one (no reload).
  useEffect(() => {
    if (!touched.current) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('shade');
    url.searchParams.delete('hex');
    if (selected.custom) url.searchParams.set('hex', selected.hex.replace('#', ''));
    else url.searchParams.set('shade', selected.code);
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  }, [selected, touched]);

  const shareUrl = useMemo(() => {
    const u = new URL('/products/paints', window.location.origin);
    if (selected.custom) u.searchParams.set('hex', selected.hex.replace('#', ''));
    else u.searchParams.set('shade', selected.code);
    return u.toString();
  }, [selected]);
  const name = selected.custom ? `Custom colour ${selected.hex}` : `${shadeName(selected, lang)} (${selected.code})`;

  return (
    <MotionConfig reducedMotion="user">
      <div className="ps-root hm-root" style={{ ['--shade' as string]: selected.hex }}>
        <Hero shades={shades} shade={selected} finish={filters.finish} pack={filters.pack} language={lang}
          autoplay={!fromUrl.code && !fromUrl.hex} onPick={selectShade} />

        <section className="hm-sec hm-studio-sec" aria-labelledby="hm-studio-t">
          <div className="ps-wrap">
            <SectionHead id="hm-studio-t" eyebrow="Colour visualiser" title="See your colour, then check if we have it"
              text="Pick a BI Paints shade or any colour you like. We show it on a wall and a bucket, then check our list for the same or the closest shade." />
          </div>
          <div id="studio" className="hm-anchor">
            <ShadeStudio shades={shades} shadesState={shadesState} onRetryShades={() => setShadesAttempt((n) => n + 1)}
              selected={selected} searchText={selected.custom ? selected.hex : selected.code}
              onSelect={selectShade} onCustom={selectCustom} mode={mode} onMode={setMode}
              filters={filters} onFilters={setFilters} packOptions={packOptions} language={lang} shareUrl={shareUrl} />
          </div>
        </section>

        <CategoryTiles />
        <FeaturedProducts />

        <div id="calculator" className="hm-anchor hm-calc">
          <PaintCalculator shadeLabel={name} packSizes={packOptions} />
        </div>

        <HowToOrder color={selected.hex} />

        <section className="hm-sec hm-sec-grey" aria-labelledby="ps-faq-t">
          <div className="ps-wrap">
            <SectionHead id="ps-faq-t" eyebrow="FAQ" title="Questions and answers" />
            <div className="ps-faq-grid">
              <div className="ps-faq">
                {FAQ.map((f) => (
                  <details key={f.q}>
                    <summary>{f.q}<ChevronDown size={18} aria-hidden="true" /></summary>
                    <p>{f.a}</p>
                  </details>
                ))}
              </div>
              <aside className="ps-card ps-contact" aria-label="Contact BI Paints">
                <h3>Talk to BI Paints</h3>
                <ul className="hm-contact-facts">
                  {WHY_FACTS.filter((f) => !f.todo && f.title !== 'Talk to a person').map((f) => <li key={f.title}>{f.title}</li>)}
                </ul>
                <p><Phone size={16} aria-hidden="true" /> <a href={CONTACT.phoneHref}>{CONTACT.phoneDisplay}</a></p>
                <p><MapPin size={16} aria-hidden="true" /> {CONTACT.place}</p>
                <a className="ps-btn ps-btn-primary ps-btn-block" href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>Browse all products</a>
                <p className="ps-note">{SCREEN_NOTE}</p>
              </aside>
            </div>
          </div>
        </section>
      </div>
    </MotionConfig>
  );
}
