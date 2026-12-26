/**
 * ResultPanel — STEP 2 + 3 of the colour visualiser: "do we have it?"
 *
 * Asks GET /api/shades/match 300 ms after the LAST colour/filter change (the
 * preview itself updates instantly). Older answers that arrive late are
 * ignored. Then shows ONE result:
 *   A exact        "Available in BI Paints"         Add to Cart, Buy Now
 *   B close        "Closest BI Paints shades"       up to 4 shades; click = preview
 *   C unavailable  same shade in other packs/finishes, then close shades, then "Ask about availability"
 *   D none         "This colour is not in our list yet" + the enquiry form right here
 * A network/server error shows "Try again" — never the enquiry form.
 */

import { useEffect, useState } from 'react';
import { AlertCircle, RotateCw, ShoppingCart } from 'lucide-react';
import type { MatchResult, Offer, ShadeSuggestion } from '../../../api/colour';
import NoTranslate from '../../../i18n/NoTranslate';
import { addToCart } from '../shop/cart';
import { CART_PATH, CHECKOUT_PATH, linkTo, navigate } from '../shop/navigation';
import type { Scene } from './AnimatedRoom';
import ColourEnquiryForm from './ColourEnquiryForm';
import type { VisualiserFilters } from './ShadePicker';
import { useColourMatch, type MatchState } from './useColourMatch';

interface Props {
  target: { hex: string; code: string | null; searchText: string | null };
  filters: VisualiserFilters;
  room: Scene;
  previewCode: string | null; // suggestion currently previewed on the wall
  onPreview: (s: { label: string; name: string; hex: string } | null) => void;
  onResult: (r: MatchResult | null) => void;
}


export function priceText(paise: number | null): string {
  if (paise == null) return 'Price on request';
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(paise / 100);
}

function closeness(de: number): string {
  if (de <= 2) return 'Very close';
  if (de <= 3.5) return 'Close';
  return 'Similar';
}

function OfferRow({ offer, filters, onAdded }: { offer: Offer; filters: VisualiserFilters; onAdded: (msg: string) => void }) {
  const preferred = offer.variants.find((v) => v.pack_litres === filters.pack) ?? offer.variants[0]!;
  const [sku, setSku] = useState(preferred.sku);
  const v = offer.variants.find((x) => x.sku === sku) ?? preferred;
  const add = (go?: string) => {
    addToCart({
      sku: v.sku, productSlug: offer.product.slug, productName: offer.product.name, categorySlug: offer.product.category_slug,
      shadeLabel: offer.shade.label, shadeName: offer.shade.name, shadeHex: offer.shade.hex,
      packLitres: v.pack_litres, twoPack: offer.product.two_pack, quantity: 1,
    });
    if (go) navigate(go);
    else onAdded(`${offer.product.name}, ${offer.shade.name} (${offer.shade.label}), ${v.pack_litres} L added to cart.`);
  };
  return (
    <div className="rp-offer">
      <div className="rp-offer-main">
        <strong>{offer.product.name}</strong>
        <span className="rp-muted">{offer.product.category}{offer.product.two_pack ? ' · Two-pack' : ''}</span>
      </div>
      <div className="rp-offer-meta">
        <label>
          <span className="ps-sr">Pack size for {offer.product.name}</span>
          <select value={sku} onChange={(e) => setSku(e.target.value)}>
            {offer.variants.map((x) => <option key={x.sku} value={x.sku}>{x.pack_litres} L</option>)}
          </select>
        </label>
        <span>{v.finish ?? 'Finish: to be confirmed'}</span>
        <span className="rp-price">{priceText(v.price_paise)}</span>
        {v.in_stock !== null && <span className={v.in_stock ? 'rp-in' : 'rp-out'}>{v.in_stock ? 'In stock' : 'Out of stock'}</span>}
      </div>
      <div className="rp-offer-actions">
        <button type="button" className="ps-btn ps-btn-primary" onClick={() => add()}><ShoppingCart size={16} aria-hidden="true" /> Add to Cart</button>
        <button type="button" className="ps-btn ps-btn-ghost" onClick={() => add(CHECKOUT_PATH)}>Buy Now</button>
      </div>
    </div>
  );
}

function SuggestionCard({ s, yourHex, active, filters, onPreview, onAdded }: {
  s: ShadeSuggestion; yourHex: string; active: boolean; filters: VisualiserFilters;
  onPreview: () => void; onAdded: (msg: string) => void;
}) {
  return (
    <li className={`rp-sugg ${active ? 'is-on' : ''}`}>
      <button type="button" className="rp-compare" onClick={onPreview} aria-pressed={active}
        aria-label={`Show ${s.shade.name}, ${s.shade.label} on the wall. ${closeness(s.delta_e)} to your colour`}>
        <span className="rp-pair">
          <span className="rp-chip" style={{ backgroundColor: yourHex }}><em>Your colour</em></span>
          <span className="rp-chip" style={{ backgroundColor: s.shade.hex }}><em>Our shade</em></span>
        </span>
        <span className="rp-sugg-text">
          <NoTranslate as="strong">{s.shade.name}</NoTranslate>
          <span className="rp-muted"><NoTranslate>{s.shade.label}</NoTranslate> · {closeness(s.delta_e)} (ΔE {s.delta_e.toFixed(1)})</span>
          <span className="rp-muted">In {s.offers.map((o) => o.product.name).join(', ')}</span>
        </span>
      </button>
      {s.offers[0] && <OfferRow offer={s.offers[0]} filters={filters} onAdded={onAdded} />}
    </li>
  );
}

interface ViewProps {
  state: MatchState;
  retry: () => void;
  target: { hex: string; code: string | null; searchText: string | null };
  filters: VisualiserFilters;
  room: Scene;
  previewCode: string | null;
  onPreview: (s: { label: string; name: string; hex: string } | null) => void;
  /** hide the exact-match block (the page shows its own product cards) */
  hideExact?: boolean;
  title?: string;
}

/** Fetches by itself (used by ShadeStudio). */
export default function ResultPanel({ target, filters, room, previewCode, onPreview, onResult }: Props) {
  const { state, retry } = useColourMatch(target, filters);
  useEffect(() => {
    onResult(state.kind === 'ready' ? state.result : null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return <ResultView state={state} retry={retry} target={target} filters={filters} room={room} previewCode={previewCode} onPreview={onPreview} />;
}

/** Shows ONE result for a match state that the page already has. */
export function ResultView({ state, retry, target, filters, room, previewCode, onPreview, hideExact = false, title = '2. Do we have it?' }: ViewProps) {
  const [showForm, setShowForm] = useState(false);
  const [added, setAdded] = useState('');
  useEffect(() => {
    setShowForm(false);
    setAdded('');
  }, [state.kind === 'ready' ? state.result : null]);

  const r = state.kind === 'ready' ? state.result : null;
  const announce =
    state.kind === 'loading' ? 'Checking our list…'
      : state.kind === 'error' ? 'Could not check our list. Try again.'
        : r!.match_type === 'exact' ? `Available in BI Paints: ${r!.exact!.shade.name}, ${r!.exact!.shade.label}.`
          : r!.match_type === 'close' ? `${r!.suggestions.length} close BI Paints ${r!.suggestions.length === 1 ? 'shade' : 'shades'} found.`
            : r!.match_type === 'unavailable' ? `${r!.exact!.shade.name} is not available as chosen. Showing other options.`
              : 'This colour is not in our list yet.';
  const form = (
    <ColourEnquiryForm hex={target.hex} searchText={target.searchText} room={room} surface={filters.surface}
      finish={filters.finish} pack={filters.pack} matchType={r?.match_type ?? null}
      onDone={() => { setShowForm(false); document.getElementById('ps-picker-title')?.scrollIntoView({ block: 'center' }); }} />
  );
  const unconfirmed = r?.attributes_unconfirmed && (filters.finish || filters.surface) && (
    <p className="rp-note">The {[filters.finish && 'finish', filters.surface && 'surface'].filter(Boolean).join(' and ')} for these products is not recorded yet. Our team will confirm.</p>
  );

  return (
    <section className="rp" aria-labelledby="rp-title" aria-busy={state.kind === 'loading'}>
      <h2 id="rp-title" className="rp-step">{title}</h2>
      <p className="ps-sr" role="status" aria-live="polite">{announce}</p>

      {state.kind === 'loading' && (
        <div className="rp-loading" aria-hidden="true">
          <span className="rp-skel" style={{ width: '60%' }} /><span className="rp-skel" /><span className="rp-skel" style={{ width: '80%' }} />
          <span className="rp-muted">Checking our list…</span>
        </div>
      )}

      {state.kind === 'error' && (
        <div className="rp-error" role="alert">
          <AlertCircle size={20} aria-hidden="true" />
          <div>
            <strong>We could not check our list right now.</strong>
            <p>{state.message}</p>
            <button type="button" className="ps-btn ps-btn-ghost" onClick={retry}>
              <RotateCw size={16} aria-hidden="true" /> Try again
            </button>
          </div>
        </div>
      )}

      {r && r.match_type === 'exact' && r.exact && !hideExact && (
        <div className="rp-body">
          <h3 className="rp-head">Available in BI Paints</h3>
          <div className="rp-shade">
            <span className="rp-swatch" style={{ backgroundColor: r.exact.shade.hex }} aria-hidden="true" />
            <div>
              <NoTranslate as="strong">{r.exact.shade.name}</NoTranslate>
              <span className="rp-muted"><NoTranslate>{r.exact.shade.label}</NoTranslate> · {r.exact.offers.length} {r.exact.offers.length === 1 ? 'product' : 'products'}</span>
            </div>
          </div>
          {unconfirmed}
          <div className="rp-offers">{r.exact.offers.map((o) => <OfferRow key={o.product.slug} offer={o} filters={filters} onAdded={setAdded} />)}</div>
          {showForm ? form : null}
        </div>
      )}

      {r && r.match_type === 'close' && (
        <div className="rp-body">
          <h3 className="rp-head">Closest BI Paints shades</h3>
          <p className="rp-muted">Your colour is not an exact BI Paints shade. These are the closest, closest first. Tap one to see it on the wall.</p>
          {unconfirmed}
          <ul className="rp-suggs">
            {r.suggestions.map((s) => (
              <SuggestionCard key={s.shade.code} s={s} yourHex={target.hex} filters={filters} onAdded={setAdded}
                active={previewCode === s.shade.label}
                onPreview={() => onPreview(previewCode === s.shade.label ? null : { label: s.shade.label, name: s.shade.name, hex: s.shade.hex })} />
            ))}
          </ul>
          {!showForm && <button type="button" className="rp-link" onClick={() => setShowForm(true)}>None of these? Ask for this colour</button>}
          {showForm && form}
        </div>
      )}

      {r && r.match_type === 'unavailable' && r.exact && (
        <div className="rp-body">
          <h3 className="rp-head">Not available as you chose it</h3>
          <p className="rp-muted">
            <NoTranslate as="strong">{r.exact.shade.name}</NoTranslate> (<NoTranslate>{r.exact.shade.label}</NoTranslate>) is
            {r.settings.require_stock ? ' out of stock or not' : ' not'} available
            {filters.pack ? ` in ${filters.pack} L` : ''}{filters.finish ? ` in ${filters.finish}` : ''}.
          </p>
          {r.same_shade_alternatives.length > 0 && (
            <>
              <h4 className="rp-sub">Same shade, other options</h4>
              <div className="rp-offers">{r.same_shade_alternatives.map((o) => <OfferRow key={o.product.slug} offer={o} filters={{ ...filters, pack: null }} onAdded={setAdded} />)}</div>
            </>
          )}
          {r.suggestions.length > 0 && (
            <>
              <h4 className="rp-sub">Close shades</h4>
              <ul className="rp-suggs">
                {r.suggestions.map((s) => (
                  <SuggestionCard key={s.shade.code} s={s} yourHex={target.hex} filters={filters} onAdded={setAdded}
                    active={previewCode === s.shade.label}
                    onPreview={() => onPreview(previewCode === s.shade.label ? null : { label: s.shade.label, name: s.shade.name, hex: s.shade.hex })} />
                ))}
              </ul>
            </>
          )}
          {!showForm && <button type="button" className="ps-btn ps-btn-ghost" onClick={() => setShowForm(true)}>Ask about availability</button>}
          {showForm && form}
        </div>
      )}

      {r && r.match_type === 'none' && (
        <div className="rp-body">
          <h3 className="rp-head">This colour is not in our list yet</h3>
          <p className="rp-muted">Send us your colour and our team will check if we can make it.</p>
          {form}
        </div>
      )}

      {added && (
        <p className="rp-added" role="status">
          {added} <a href={CART_PATH} onClick={linkTo(CART_PATH)}>View cart</a>
        </p>
      )}
    </section>
  );
}
