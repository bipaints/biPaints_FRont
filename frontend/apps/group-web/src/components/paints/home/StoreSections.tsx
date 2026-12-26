/**
 * Store home sections, in the same visual language as the rest of
 * bigroups.in: centred gold eyebrow + serif heading, white / light-grey
 * section backgrounds, white cards, gentle fade-up on scroll (lib/motion).
 *
 *  - SectionHead      the shared heading block
 *  - CategoryTiles    product categories (real data: the items we make)
 *  - FeaturedProducts four products (real data)
 *  - HowToOrder       four steps
 */

import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Droplet, Palette, PhoneCall, Send } from 'lucide-react';
import { getCategories, getProducts, type CatalogCategory, type CatalogProduct } from '../../../api/catalog';
import { cardUp, fadeUp, staggerContainer, viewportOnce } from '../../../lib/motion';
import { categoryMedia } from '../shop/categoryMedia';
import { listMemory } from '../shop/listMemory';
import { linkTo, navigate, SHOP_LIST } from '../shop/navigation';
import PackShot from '../shop/PackShot';
import { ProductCard } from '../shop/ui';

type Load<T> = { state: 'loading' } | { state: 'ready'; data: T } | { state: 'error' };

function useLoad<T>(fn: (signal: AbortSignal) => Promise<T>): [Load<T>, () => void] {
  const [load, setLoad] = useState<Load<T>>({ state: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setLoad({ state: 'loading' });
    fn(c.signal).then((data) => setLoad({ state: 'ready', data })).catch(() => !c.signal.aborted && setLoad({ state: 'error' }));
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  return [load, () => setAttempt((n) => n + 1)];
}

function LoadError({ what, retry }: { what: string; retry: () => void }) {
  return (
    <div className="hm-message" role="alert">
      <span><strong>Could not load {what}.</strong> The server may take a minute to wake up.</span>
      <button type="button" className="ps-btn ps-btn-ghost" onClick={retry}>Try again</button>
    </div>
  );
}

export function SectionHead({ eyebrow, title, text, id }: { eyebrow: string; title: ReactNode; text?: string; id: string }) {
  return (
    <motion.div className="hm-head" variants={fadeUp} initial="hidden" whileInView="visible" viewport={viewportOnce}>
      <p className="ps-eyebrow">{eyebrow}</p>
      <h2 id={id}>{title}</h2>
      {text && <p className="hm-head-text">{text}</p>}
    </motion.div>
  );
}

// ------------------------------------------------------------- categories
export function CategoryTiles() {
  const [load, retry] = useLoad<CatalogCategory[]>((s) => getCategories(s));
  const open = (slug: string) => {
    Object.assign(listMemory, { category: slug, query: '' });
    navigate(SHOP_LIST);
  };
  return (
    <section className="hm-sec hm-sec-grey" aria-labelledby="hm-cats-t">
      <div className="ps-wrap">
        <SectionHead id="hm-cats-t" eyebrow="Our range" title="Coatings for every surface"
          text="Enamels, epoxy and PU coatings, primers, thinners and more, made by BI Paints." />
        {load.state === 'loading' && (
          <div className="hm-cat-grid">{Array.from({ length: 6 }, (_, i) => <div key={i} className="hm-skel" style={{ height: 190 }} />)}</div>
        )}
        {load.state === 'error' && <LoadError what="our range" retry={retry} />}
        {load.state === 'ready' && load.data.length === 0 && <p className="hm-message">Our range is coming soon.</p>}
        {load.state === 'ready' && load.data.length > 0 && (
          <motion.ul className="hm-cat-grid" variants={staggerContainer(0.06)} initial="hidden" whileInView="visible" viewport={viewportOnce}>
            {load.data.map((c) => {
              const m = categoryMedia(c.slug);
              return (
                <motion.li key={c.slug} variants={cardUp}>
                  <button type="button" className="hm-cat" style={{ ['--cat' as string]: m.accent }} onClick={() => open(c.slug)}
                    aria-label={`${c.name}, ${c.product_count} ${c.product_count === 1 ? 'product' : 'products'}`}>
                    <span className="hm-cat-art" aria-hidden="true">
                      <svg className="hm-cat-swash" viewBox="0 0 300 120" preserveAspectRatio="none">
                        <path d="M-10 70 C50 30 100 100 160 60 C220 22 260 80 310 44 L310 130 L-10 130 Z" fill="var(--cat)" opacity="0.18" />
                        <path d="M-10 96 C70 64 130 120 200 86 C250 62 280 92 310 76 L310 130 L-10 130 Z" fill="var(--cat)" opacity="0.38" />
                      </svg>
                      <PackShot className="hm-cat-pack" name={c.name} category="" accent={m.accent} packLitres={20} />
                    </span>
                    <span className="hm-cat-name">{c.name}</span>
                    <span className="hm-cat-count">{c.product_count} {c.product_count === 1 ? 'product' : 'products'}</span>
                  </button>
                </motion.li>
              );
            })}
          </motion.ul>
        )}
      </div>
    </section>
  );
}

// --------------------------------------------------------- featured products
export function FeaturedProducts() {
  const [load, retry] = useLoad<CatalogProduct[]>((s) => getProducts('', s));
  // The products with the most shades: they show the range best.
  const featured = load.state === 'ready' ? [...load.data].sort((a, b) => b.shade_count - a.shade_count).slice(0, 4) : [];
  return (
    <section className="hm-sec" aria-labelledby="hm-feat-t">
      <div className="ps-wrap">
        <SectionHead id="hm-feat-t" eyebrow="Featured products" title="Popular BI Paints products"
          text="Choose shade and pack size, send your request, and our team confirms price, GST and delivery." />
        {load.state === 'loading' && (
          <div className="pc-grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="hm-skel" style={{ height: 380 }} />)}</div>
        )}
        {load.state === 'error' && <LoadError what="the products" retry={retry} />}
        {load.state === 'ready' && featured.length === 0 && <p className="hm-message">Products are coming soon. Please call us.</p>}
        {featured.length > 0 && (
          <>
            <motion.div className="pc-root hm-feat" variants={staggerContainer(0.08)} initial="hidden" whileInView="visible" viewport={viewportOnce}>
              <div className="pc-grid hm-feat-grid">
                {featured.map((p) => (
                  <motion.div key={p.slug} variants={cardUp} className="hm-feat-item"><ProductCard product={p} /></motion.div>
                ))}
              </div>
            </motion.div>
            <div className="hm-center">
              <a className="ps-btn ps-btn-ghost" href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>
                View all products <ArrowRight size={18} aria-hidden="true" />
              </a>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

// -------------------------------------------------------------- how to order
const STEPS = [
  { icon: Palette, title: 'Choose a colour', text: 'See it on a bucket and on a wall in the visualiser.' },
  { icon: Droplet, title: 'Pick product and pack', text: 'Select the product, shade and pack size for your job.' },
  { icon: Send, title: 'Send your request', text: 'Add your delivery address. No payment is taken online yet.' },
  { icon: PhoneCall, title: 'We call you', text: 'Our team confirms the price, GST and delivery date.' },
];

export function HowToOrder({ color }: { color: string }) {
  return (
    <section className="hm-sec" aria-labelledby="hm-how-t">
      <div className="ps-wrap">
        <SectionHead id="hm-how-t" eyebrow="How to order" title="From colour to delivery" />
        <motion.ol className="hm-steps" variants={staggerContainer(0.1)} initial="hidden" whileInView="visible" viewport={viewportOnce}>
          {STEPS.map((s, i) => (
            <motion.li key={s.title} variants={cardUp}>
              <span className="hm-step-blob" style={{ ['--blob' as string]: color }} aria-hidden="true"><s.icon size={22} /></span>
              <span className="hm-step-no">Step {i + 1}</span>
              <h3>{s.title}</h3>
              <p>{s.text}</p>
            </motion.li>
          ))}
        </motion.ol>
      </div>
    </section>
  );
}
