/**
 * ProductCatalog — the BI Paints shop front on /products/paints.
 *
 * - Category sidebar (chips on phones), "In stock only", sorting.
 * - The search box also finds shades and SKUs ("jet black", "RAL 9005"),
 *   because the server searches them.
 * - Filters are remembered while the visitor opens a product and comes back.
 *
 * Safe fallback: if the catalogue is not set up on the server yet (404 or no
 * products), `fallback` (the old "coming soon" section) is shown instead.
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Factory, PhoneCall, RotateCw, Send, Truck } from 'lucide-react';
import { CatalogError, getCategories, getProducts, type CatalogCategory, type CatalogProduct } from '../../api/catalog';
import { listMemory, type Sort } from './shop/listMemory';
import { SHOW_STOCK } from './shop/config';
import { ProductCard, ProductGridSkeleton, SearchBox } from './shop/ui';
import './paintsCatalog.css';

type Status = 'loading' | 'ready' | 'unavailable' | 'error';
const ALL = '';
const memory = listMemory; // filters survive opening a product and coming back

function sortProducts(list: CatalogProduct[], sort: Sort): CatalogProduct[] {
  if (sort === 'name') return [...list].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'shades') return [...list].sort((a, b) => b.shade_count - a.shade_count);
  // Recommended: the server's order (category, then name); in-stock first only when stock is shown.
  return SHOW_STOCK ? [...list].sort((a, b) => Number(b.in_stock) - Number(a.in_stock)) : list;
}

export default function ProductCatalog({ fallback }: { fallback: ReactNode }) {
  const [status, setStatus] = useState<Status>('loading');
  const [categories, setCategories] = useState<CatalogCategory[]>([]);
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [category, setCategory] = useState(memory.category);
  const [query, setQuery] = useState(memory.query);
  const [inStockOnly, setInStockOnly] = useState(memory.inStockOnly);
  const [sort, setSort] = useState<Sort>(memory.sort);
  const [searchResults, setSearchResults] = useState<CatalogProduct[] | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [autoFocus] = useState(() => {
    const f = memory.focusSearch;
    memory.focusSearch = false;
    return f;
  });

  Object.assign(memory, { category, query, inStockOnly, sort });

  useEffect(() => {
    const controller = new AbortController();
    setStatus('loading');
    Promise.all([getCategories(controller.signal), getProducts('', controller.signal)])
      .then(([cats, prods]) => {
        setCategories(cats);
        setProducts(prods);
        setStatus(prods.length > 0 ? 'ready' : 'unavailable');
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return;
        setStatus(e instanceof CatalogError && e.status === 404 ? 'unavailable' : 'error');
      });
    return () => controller.abort();
  }, [attempt]);

  // Search on the server, 300 ms after typing stops.
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSearchResults(null);
      return;
    }
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      getProducts(q, controller.signal)
        .then(setSearchResults)
        .catch(() => !controller.signal.aborted && setSearchResults([]));
    }, 300);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const visible = useMemo(() => {
    const list = (searchResults ?? products).filter(
      (p) => (category === ALL || p.category.slug === category) && (!inStockOnly || p.in_stock),
    );
    return sortProducts(list, sort);
  }, [searchResults, products, category, inStockOnly, sort]);

  if (status === 'unavailable') return <>{fallback}</>;

  const categoryName = categories.find((c) => c.slug === category)?.name;
  const resetFilters = () => {
    setCategory(ALL);
    setQuery('');
    setInStockOnly(false);
  };

  return (
    <div className="pc-root">
      <div className="pc-container">
        <div className="pc-intro" style={{ paddingTop: 48 }}>
          <div>
            <p className="pc-eyebrow">BI Paints shop</p>
            <h2>Industrial coatings, made in our factory</h2>
            <p>
              Choose the product, shade and pack size, add it to your cart and send us your delivery address.
              There is no online payment: our sales team sends you a quotation with price, GST and delivery.
            </p>
          </div>
          <div className="pc-perks">
            <div className="pc-perk">
              <Factory size={20} aria-hidden="true" />
              <div><strong>Made by BI Paints</strong>Enamels, epoxy, PU, primers and thinners.</div>
            </div>
            <div className="pc-perk">
              <Send size={20} aria-hidden="true" />
              <div><strong>No online payment</strong>Send an order request, get a quotation.</div>
            </div>
            <div className="pc-perk">
              <Truck size={20} aria-hidden="true" />
              <div><strong>Delivered to your site</strong>Add your full address at checkout.</div>
            </div>
            <div className="pc-perk">
              <PhoneCall size={20} aria-hidden="true" />
              <div><strong>Need advice?</strong>Call <a className="pc-link" href="tel:+917211168101">+91 72111 68101</a></div>
            </div>
          </div>
        </div>

        {status === 'loading' && (
          <div className="pc-shop">
            <div className="pc-sidebar pc-skeleton" style={{ height: 420 }} />
            <ProductGridSkeleton />
          </div>
        )}

        {status === 'error' && (
          <div className="pc-message" role="alert" style={{ marginTop: 28 }}>
            <strong>Could not load the products.</strong>
            Please check your internet connection. The server may take up to a minute to wake up.
            <div>
              <button type="button" className="pc-btn pc-btn-outline" onClick={() => setAttempt((n) => n + 1)}>
                <RotateCw size={16} aria-hidden="true" /> Try again
              </button>
            </div>
          </div>
        )}

        {status === 'ready' && (
          <div className="pc-shop">
            <aside className="pc-sidebar" aria-label="Categories">
              <h3>Categories</h3>
              <button type="button" className="pc-cat-btn" aria-pressed={category === ALL} onClick={() => setCategory(ALL)}>
                All products <span>{products.length}</span>
              </button>
              {categories.map((c) => (
                <button key={c.slug} type="button" className="pc-cat-btn" aria-pressed={category === c.slug}
                  onClick={() => setCategory(c.slug)}>
                  {c.name} <span>{c.product_count}</span>
                </button>
              ))}
            </aside>

            {/* min-width 0: lets the chip row scroll inside the grid column instead of widening the page on phones */}
            <div style={{ minWidth: 0 }}>
              <div className="pc-chips" role="group" aria-label="Categories">
                <button type="button" className="pc-chip" aria-pressed={category === ALL} onClick={() => setCategory(ALL)}>
                  All
                </button>
                {categories.map((c) => (
                  <button key={c.slug} type="button" className="pc-chip" aria-pressed={category === c.slug}
                    onClick={() => setCategory(c.slug)}>
                    {c.name}
                  </button>
                ))}
              </div>

              <div className="pc-toolbar">
                <div className="pc-toolbar-search">
                  <SearchBox value={query} onChange={setQuery} placeholder="Search products, colours or RAL codes" autoFocus={autoFocus} />
                </div>
                <span className="pc-toolbar-count" aria-live="polite">
                  <strong>{visible.length}</strong> {visible.length === 1 ? 'product' : 'products'}
                  {categoryName && <> in {categoryName}</>}
                  {query.trim() && <> for “{query.trim()}”</>}
                </span>
                <div className="pc-toolbar-right">
                  {SHOW_STOCK && (
                    <label className="pc-toggle">
                      <input type="checkbox" checked={inStockOnly} onChange={(e) => setInStockOnly(e.target.checked)} />
                      In stock only
                    </label>
                  )}
                  <label>
                    <span className="pc-sr-only">Sort by</span>
                    <select className="pc-select" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
                      <option value="recommended">Sort: Recommended</option>
                      <option value="name">Sort: Name A–Z</option>
                      <option value="shades">Sort: Most shades</option>
                    </select>
                  </label>
                </div>
              </div>

              {visible.length > 0 ? (
                <div className="pc-grid">
                  {visible.map((p) => (
                    <ProductCard key={p.slug} product={p} />
                  ))}
                </div>
              ) : (
                <div className="pc-message">
                  <strong>No products found</strong>
                  Try another colour name or RAL code, or clear the filters.
                  <div>
                    <button type="button" className="pc-btn pc-btn-outline" onClick={resetFilters}>
                      Clear filters
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
