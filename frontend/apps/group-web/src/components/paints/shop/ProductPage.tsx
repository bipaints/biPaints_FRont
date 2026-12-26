/**
 * ProductPage — /products/paints/{slug}
 *
 * Gallery (pack shot + application photo) | shade, pack size, quantity,
 * Add to cart. Below: typical uses, specifications, related products.
 */

import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, ChevronRight, FileText, Layers, PhoneCall, ShoppingCart } from 'lucide-react';
import {
  CatalogError, getProduct, getProducts,
  type CatalogProduct, type CatalogProductDetail, type CatalogShade, type CatalogVariant,
} from '../../../api/catalog';
import { addToCart, useCart } from './cart';
import { SHOW_STOCK } from './config';
import { categoryMedia, productImage } from './categoryMedia';
import { CART_PATH, CHECKOUT_PATH, linkTo, navigate, SHOP_LIST } from './navigation';
import PackShot from './PackShot';
import { ProductCard, QtyStepper, SearchBox } from './ui';

interface ShadeGroup {
  key: string; // shade code, or "none"
  shade: CatalogShade | null;
  variants: CatalogVariant[];
  inStock: boolean;
}

function groupByShade(variants: CatalogVariant[]): ShadeGroup[] {
  const map = new Map<string, ShadeGroup>();
  for (const v of variants) {
    const key = v.shade?.code ?? 'none';
    const g = map.get(key) ?? { key, shade: v.shade, variants: [], inStock: false };
    g.variants.push(v);
    g.inStock ||= v.in_stock;
    map.set(key, g);
  }
  return [...map.values()];
}

const shadeTitle = (s: CatalogShade | null) => (s ? s.name ?? s.label : 'Standard');

function Swatch({ shade }: { shade: CatalogShade }) {
  return (
    <span className={`pc-swatch ${shade.hex ? '' : 'pc-swatch-unknown'}`} style={shade.hex ? { background: shade.hex } : undefined}>
      {!shade.hex && shade.code.replace(/^0/, '')}
    </span>
  );
}

export default function ProductPage({ slug }: { slug: string }) {
  const [product, setProduct] = useState<CatalogProductDetail | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'missing' | 'error'>('loading');
  const [related, setRelated] = useState<CatalogProduct[]>([]);
  const [shadeKey, setShadeKey] = useState<string | null>(null);
  const [pack, setPack] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [view, setView] = useState<'pack' | 'photo'>('pack');
  const [filter, setFilter] = useState('');
  const [added, setAdded] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const cart = useCart();

  useEffect(() => {
    const controller = new AbortController();
    setState('loading');
    setAdded(null);
    setQty(1);
    setFilter('');
    setView('pack');
    getProduct(slug, controller.signal)
      .then((p) => {
        setProduct(p);
        const groups = groupByShade(p.variants);
        const first = groups.find((g) => g.inStock) ?? groups[0];
        setShadeKey(first?.key ?? null);
        setPack((first?.variants.find((v) => v.in_stock) ?? first?.variants[0])?.pack_litres ?? null);
        setState('ready');
        document.title = `${p.name} – BI Paints`;
        // Related products from the same category (best effort).
        getProducts('', controller.signal)
          .then((all) => setRelated(all.filter((x) => x.category.slug === p.category.slug && x.slug !== p.slug).slice(0, 4)))
          .catch(() => setRelated([]));
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setState(e instanceof CatalogError && e.status === 404 ? 'missing' : 'error');
      });
    return () => controller.abort();
  }, [slug, attempt]);

  const groups = useMemo(() => (product ? groupByShade(product.variants) : []), [product]);
  const group = groups.find((g) => g.key === shadeKey) ?? null;
  const variant = group?.variants.find((v) => v.pack_litres === pack) ?? group?.variants[0] ?? null;
  const hasShades = groups.some((g) => g.shade);
  const visibleGroups = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter((g) => [g.shade?.name, g.shade?.label, g.shade?.code].some((x) => x?.toLowerCase().includes(q)));
  }, [groups, filter]);
  const inCart = variant ? cart.find((l) => l.sku === variant.sku)?.quantity ?? 0 : 0;

  function chooseShade(g: ShadeGroup) {
    setShadeKey(g.key);
    setAdded(null);
    // Keep the pack size if this shade has it, otherwise pick the best one.
    if (!g.variants.some((v) => v.pack_litres === pack)) {
      setPack((g.variants.find((v) => v.in_stock) ?? g.variants[0])!.pack_litres);
    }
    setView('pack');
  }

  function add(goTo?: string) {
    if (!product || !variant) return;
    addToCart({
      sku: variant.sku,
      productSlug: product.slug,
      productName: product.name,
      categorySlug: product.category.slug,
      shadeLabel: variant.shade?.label ?? null,
      shadeName: variant.shade?.name ?? null,
      shadeHex: variant.shade?.hex ?? null,
      packLitres: variant.pack_litres,
      twoPack: variant.two_pack,
      quantity: qty,
    });
    if (goTo) navigate(goTo);
    else setAdded(variant.sku);
  }


  if (state === 'loading' || state === 'missing' || state === 'error' || !product) {
    return (
      <div className="pc-root pc-page-top">
        <div className="pc-container" style={{ paddingTop: 32 }}>
          {state === 'loading' && (
            <div className="pc-pdp">
              <div className="pc-skeleton" style={{ aspectRatio: '1 / 1' }} />
              <div className="pc-skeleton" style={{ height: 480 }} />
            </div>
          )}
          {state === 'missing' && (
            <div className="pc-message">
              <strong>Product not found</strong>
              It may have been renamed or is no longer sold.
              <div>
                <a className="pc-btn pc-btn-dark" href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>See all products</a>
              </div>
            </div>
          )}
          {state === 'error' && (
            <div className="pc-message" role="alert">
              <strong>Could not load this product.</strong>
              Please check your internet connection and try again.
              <div>
                <button type="button" className="pc-btn pc-btn-outline" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  const media = categoryMedia(product.category.slug);
  const photo = productImage(product.category.slug, product.slug);
  const pack3d = (
    <PackShot name={product.name} category={product.category.name} accent={media.accent}
      packLitres={variant?.pack_litres ?? 20} shadeLabel={variant?.shade?.label} shadeHex={variant?.shade?.hex} />
  );
  const selectedText = [group?.shade ? `${shadeTitle(group.shade)} (${group.shade.label})` : null, variant ? `${variant.pack_litres} L` : null]
    .filter(Boolean).join(' · ');

  return (
    <div className="pc-root pc-page-top">
      <div className="pc-container">
        <nav className="pc-crumbs" aria-label="Breadcrumb">
          <a href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>Shop</a>
          <ChevronRight size={14} aria-hidden="true" />
          <span>{product.category.name}</span>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">{product.name}</span>
        </nav>

        <div className="pc-pdp">
          {/* ---------- Gallery ---------- */}
          <div className="pc-gallery">
            <div className="pc-gallery-main">
              {view === 'pack' ? pack3d : <img src={photo} alt={`${product.category.name} in use`} />}
            </div>
            <div className="pc-gallery-thumbs">
              <button type="button" className="pc-thumb" aria-pressed={view === 'pack'} onClick={() => setView('pack')} aria-label="Show pack">
                {pack3d}
              </button>
              <button type="button" className="pc-thumb" aria-pressed={view === 'photo'} onClick={() => setView('photo')} aria-label="Show application photo">
                <img src={photo} alt="" />
              </button>
            </div>
          </div>

          {/* ---------- Buy box ---------- */}
          <div className="pc-info">
            <span className="pc-card-cat">{product.category.name}</span>
            <h1>{product.name}</h1>
            <div className="pc-badges" style={{ marginBottom: 14 }}>
              {SHOW_STOCK && (
                <span className={`pc-badge ${product.in_stock ? 'pc-badge-ok' : 'pc-badge-muted'}`}>
                  {product.in_stock ? 'In stock' : 'Out of stock'}
                </span>
              )}
              {hasShades && <span className="pc-badge">{product.shade_count} shades</span>}
              {product.two_pack && <span className="pc-badge">Two-pack system</span>}
            </div>
            <p className="pc-info-lead">{product.description ?? media.blurb}</p>

            <div className="pc-panel">
              {hasShades && (
                <div className="pc-option">
                  <div className="pc-option-head">
                    <h2>Shade</h2>
                    <span>{group?.shade ? <><strong>{shadeTitle(group.shade)}</strong> · {group.shade.label}</> : 'Choose a shade'}</span>
                  </div>
                  {groups.length > 12 && (
                    <div className="pc-swatch-filter">
                      <SearchBox value={filter} onChange={setFilter} placeholder="Find a shade: name or code, e.g. 9005" />
                    </div>
                  )}
                  <div className="pc-swatches" role="radiogroup" aria-label="Shade">
                    {visibleGroups.map((g) => (
                      <button
                        key={g.key}
                        type="button"
                        role="radio"
                        aria-checked={g.key === shadeKey}
                        aria-pressed={g.key === shadeKey}
                        className={`pc-swatch-btn ${!SHOW_STOCK || g.inStock ? '' : 'pc-swatch-out'}`}
                        onClick={() => chooseShade(g)}
                        title={`${shadeTitle(g.shade)}${g.shade ? ` (${g.shade.label})` : ''}${!SHOW_STOCK || g.inStock ? '' : ' – out of stock'}`}
                      >
                        {g.shade && <Swatch shade={g.shade} />}
                        <span>{shadeTitle(g.shade)}</span>
                      </button>
                    ))}
                  </div>
                  {visibleGroups.length === 0 && <p className="pc-buy-note">No shade matches “{filter}”.</p>}
                  <p className="pc-buy-note">Colours on screen are indicative. Please check the physical shade card before ordering.</p>
                </div>
              )}

              <div className="pc-option">
                <div className="pc-option-head">
                  <h2>Pack size</h2>
                  {SHOW_STOCK && variant && (
                    <span className="pc-stock" style={{ color: variant.in_stock ? 'var(--pc-ok)' : 'var(--pc-muted)' }}>
                      <span className={`pc-dot ${variant.in_stock ? 'pc-dot-ok' : ''}`} aria-hidden="true" />
                      {variant.in_stock ? 'In stock' : 'Out of stock'}
                    </span>
                  )}
                </div>
                <div className="pc-packs" role="radiogroup" aria-label="Pack size">
                  {group?.variants.map((v) => (
                    <button key={v.sku} type="button" role="radio" aria-checked={v.pack_litres === variant?.pack_litres}
                      aria-pressed={v.pack_litres === variant?.pack_litres} className="pc-pack-btn"
                      onClick={() => { setPack(v.pack_litres); setAdded(null); }}>
                      <strong>{v.pack_litres} L</strong>
                      <span>{v.pack_litres <= 5 ? 'Tin' : 'Pail / drum'}</span>
                    </button>
                  ))}
                </div>
                {SHOW_STOCK && variant && !variant.in_stock && (
                  <p className="pc-alert pc-alert-info" style={{ marginTop: 14 }}>
                    Out of stock right now. You can still send a request: our team will confirm when it can be supplied.
                  </p>
                )}
              </div>

              <div className="pc-option">
                <div className="pc-option-head">
                  <h2>Quantity</h2>
                  {variant && <span>{qty} × {variant.pack_litres} L = <strong>{qty * variant.pack_litres} litres</strong></span>}
                </div>
                <div className="pc-buy">
                  <QtyStepper value={qty} onChange={(n) => { setQty(n); setAdded(null); }} label="Number of packs" />
                  <button type="button" className="pc-btn pc-btn-primary" onClick={() => add()} disabled={!variant} style={{ flex: 1 }}>
                    <ShoppingCart size={18} aria-hidden="true" /> Add to cart
                  </button>
                  <button type="button" className="pc-btn pc-btn-dark" onClick={() => add(CHECKOUT_PATH)} disabled={!variant}>
                    Order now
                  </button>
                </div>
                {added === variant?.sku && (
                  <div className="pc-added" role="status">
                    <span><CheckCircle2 size={16} aria-hidden="true" style={{ verticalAlign: -3, marginRight: 6 }} />
                      Added to cart{inCart > qty ? ` (${inCart} packs in cart)` : ''}</span>
                    <a className="pc-link" href={CART_PATH} onClick={linkTo(CART_PATH)}>View cart</a>
                  </div>
                )}
              </div>
            </div>

            <div className="pc-assure">
              <ul>
                <li><FileText size={18} aria-hidden="true" /><span><strong>No payment now.</strong> You send an order request; our sales team replies with a quotation (price, GST and delivery).</span></li>
                {product.two_pack && (
                  <li><Layers size={18} aria-hidden="true" /><span><strong>Two-pack system.</strong> Supplied with its matching hardener (curing agent). Mix as per the product data sheet.</span></li>
                )}
                <li><PhoneCall size={18} aria-hidden="true" /><span><strong>Need technical advice?</strong> Call <a className="pc-link" href="tel:+917211168101">+91 72111 68101</a>.</span></li>
              </ul>
            </div>
          </div>
        </div>

        {/* ---------- Details ---------- */}
        <div className="pc-details">
          <section>
            <h2>About this product</h2>
            <p className="pc-info-lead">{product.description ?? media.blurb}</p>
            {media.uses.length > 0 && (
              <>
                <h3 style={{ margin: '8px 0 6px', fontSize: 15, color: 'var(--pc-ink)' }}>Typical uses</h3>
                <ul>{media.uses.map((u) => <li key={u}>{u}</li>)}</ul>
              </>
            )}
          </section>
          <section>
            <h2>Specifications</h2>
            <table className="pc-spec">
              <tbody>
                <tr><th>Brand</th><td>BI Paints</td></tr>
                <tr><th>Category</th><td>{product.category.name}</td></tr>
                <tr><th>System</th><td>{product.two_pack ? 'Two-pack (base + hardener)' : 'Single pack'}</td></tr>
                <tr><th>Pack sizes</th><td>{product.pack_sizes.map((p) => `${p} L`).join(', ')}</td></tr>
                <tr><th>Shades available</th><td>{hasShades ? product.shade_count : 'Clear / no colour'}</td></tr>
                {variant && <tr><th>Selected</th><td>{selectedText}</td></tr>}
                {variant && <tr><th>SKU</th><td>{variant.sku}</td></tr>}
              </tbody>
            </table>
          </section>
        </div>

        {related.length > 0 && (
          <div className="pc-related">
            <h2 className="pc-section-title">More in {product.category.name}</h2>
            <div className="pc-grid">
              {related.map((p) => <ProductCard key={p.slug} product={p} />)}
            </div>
          </div>
        )}
      </div>

      {/* Phones: Add to cart always within reach */}
      <div className="pc-mobile-buy">
        <div>
          <strong>{product.name}</strong>
          {selectedText} · {qty} {qty === 1 ? 'pack' : 'packs'}
        </div>
        <button type="button" className="pc-btn pc-btn-primary" onClick={() => add()} disabled={!variant}>
          <ShoppingCart size={18} aria-hidden="true" /> Add
        </button>
      </div>
    </div>
  );
}
