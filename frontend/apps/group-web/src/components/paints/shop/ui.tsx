/**
 * Small building blocks shared by the shop pages.
 */

import { ArrowRight, Droplets, Minus, Package, Plus, Search, ShoppingCart } from 'lucide-react';
import { useRef, type ReactNode } from 'react';
import type { CatalogProduct } from '../../../api/catalog';
import { cartCount, MAX_QTY, useCart } from './cart';
import { SHOW_STOCK } from './config';
import { categoryMedia, productImage } from './categoryMedia';
import { CART_PATH, linkTo, productPath, sectionLink, SHOP_LIST, SHOP_ROOT } from './navigation';
import '../paintsCatalog.css';
import PackShot from './PackShot';

/** Store links in the sticky bar (sections of the store home, or pages). */
const STORE_LINKS = [
  { label: 'Colours', href: `${SHOP_ROOT}#colours` },
  { label: 'Visualiser', href: `${SHOP_ROOT}#studio` },
  { label: 'Shop', href: SHOP_LIST },
  { label: 'Calculator', href: `${SHOP_ROOT}#calculator` },
];

/** Sticky store bar under the site header: logo, store links, (search), cart. */
export function ShopBar({ search }: { search?: ReactNode }) {
  const lines = useCart();
  const count = cartCount(lines);
  const here = typeof window !== 'undefined' ? window.location.pathname.replace(/\/$/, '') : '';
  return (
    <div className="pc-shopbar">
      <div className="pc-container pc-shopbar-inner">
        <a href={SHOP_ROOT} onClick={linkTo(SHOP_ROOT)} className="pc-shopbar-brand" aria-label="BI Paints store home">
          <img src="/bi-paints-logo.svg" alt="BI Paints" width={118} height={23} className="pc-shopbar-logo" />
        </a>
        <nav className="pc-storenav" aria-label="Store">
          {STORE_LINKS.map((l) => (
            <a key={l.label} href={l.href} onClick={l.href.includes('#') ? sectionLink(l.href) : linkTo(l.href)}
              aria-current={!l.href.includes('#') && here === l.href ? 'page' : undefined}>
              {l.label}
            </a>
          ))}
        </nav>
        <div className="pc-shopbar-search">{search}</div>
        <a
          href={CART_PATH}
          onClick={linkTo(CART_PATH)}
          className="pc-cart-btn"
          aria-label={`Cart, ${count} ${count === 1 ? 'pack' : 'packs'}`}
        >
          <ShoppingCart size={18} aria-hidden="true" />
          <span className="pc-cart-label">Cart</span>
          <span className="pc-cart-count">{count}</span>
        </a>
      </div>
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, autoFocus = false }: {
  value: string; onChange: (v: string) => void; placeholder: string; autoFocus?: boolean;
}) {
  return (
    <label className="pc-search">
      <span className="pc-sr-only">{placeholder}</span>
      <Search size={17} aria-hidden="true" />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoFocus={autoFocus} />
    </label>
  );
}

/** − 5 + : number of packs. */
export function QtyStepper({ value, onChange, small = false, label = 'Quantity' }: {
  value: number; onChange: (n: number) => void; small?: boolean; label?: string;
}) {
  // Count from the LATEST number, so two very quick clicks give +2 (not +1).
  const latest = useRef(value);
  latest.current = value;
  const set = (n: number) => {
    latest.current = Math.min(MAX_QTY, Math.max(1, n || 1));
    onChange(latest.current);
  };
  return (
    <div className={`pc-qty ${small ? 'pc-qty-sm' : ''}`} role="group" aria-label={label}>
      <button type="button" onClick={() => set(latest.current - 1)} disabled={value <= 1} aria-label="One less">
        <Minus size={16} />
      </button>
      <input
        type="number"
        inputMode="numeric"
        min={1}
        max={MAX_QTY}
        value={value}
        aria-label={`${label} (packs)`}
        onChange={(e) => set(parseInt(e.target.value, 10))}
      />
      <button type="button" onClick={() => set(latest.current + 1)} disabled={value >= MAX_QTY} aria-label="One more">
        <Plus size={16} />
      </button>
    </div>
  );
}

export function ProductCard({ product }: { product: CatalogProduct }) {
  const media = categoryMedia(product.category.slug);
  const href = productPath(product.slug);
  return (
    <a href={href} onClick={linkTo(href)} className="pc-card">
      <div className="pc-card-media">
        <img src={productImage(product.category.slug, product.slug)} alt="" loading="lazy" />
        <div className="pc-card-tags">
          {SHOW_STOCK && (
            <span className={`pc-badge ${product.in_stock ? 'pc-badge-ok' : 'pc-badge-muted'}`}>
              {product.in_stock ? 'In stock' : 'Out of stock'}
            </span>
          )}
          {product.two_pack && <span className="pc-badge pc-badge-dark">Two-pack</span>}
        </div>
        <PackShot
          className="pc-card-pack"
          name={product.name}
          category={product.category.name}
          accent={media.accent}
          packLitres={product.pack_sizes[product.pack_sizes.length - 1]}
        />
      </div>
      <div className="pc-card-body">
        <span className="pc-card-cat">{product.category.name}</span>
        {/* Product names are brand names: never machine-translated */}
        <h3 className="notranslate" translate="no">{product.name}</h3>
        <p className="pc-card-blurb">{media.blurb}</p>
        <div className="pc-card-facts">
          <span>
            <Droplets size={14} aria-hidden="true" />
            {product.shade_count > 0 ? `${product.shade_count} ${product.shade_count === 1 ? 'shade' : 'shades'}` : 'Clear / no colour'}
          </span>
          <span>
            <Package size={14} aria-hidden="true" />
            {product.pack_sizes.map((p) => `${p} L`).join(', ')}
          </span>
        </div>
        <span className="pc-card-cta">
          {product.shade_count > 1 ? 'Choose shade' : 'View product'} <ArrowRight size={16} aria-hidden="true" />
        </span>
      </div>
    </a>
  );
}

export function ProductGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="pc-grid" aria-label="Loading products">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="pc-skeleton" style={{ height: 360 }} />
      ))}
    </div>
  );
}
