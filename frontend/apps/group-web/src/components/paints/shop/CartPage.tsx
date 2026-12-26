/**
 * CartPage — /products/paints/cart
 */

import { useEffect } from 'react';
import { ArrowRight, ShoppingCart, Trash2 } from 'lucide-react';
import { cartCount, cartLitres, removeFromCart, setQuantity, useCart, type CartLine } from './cart';
import { categoryMedia } from './categoryMedia';
import { CHECKOUT_PATH, linkTo, productPath, SHOP_LIST } from './navigation';
import PackShot from './PackShot';
import { QtyStepper } from './ui';

export function LineImage({ line }: { line: CartLine }) {
  return (
    <div className="pc-line-img">
      <PackShot name={line.productName} category="" accent={categoryMedia(line.categorySlug).accent}
        packLitres={line.packLitres} shadeLabel={line.shadeLabel} shadeHex={line.shadeHex} />
    </div>
  );
}

export function shadeText(line: CartLine): string | null {
  if (!line.shadeLabel) return null;
  return line.shadeName ? `${line.shadeName} (${line.shadeLabel})` : line.shadeLabel;
}

export function Steps({ step }: { step: 1 | 2 | 3 }) {
  const names = ['Cart', 'Delivery details', 'Confirmation'];
  return (
    <ol className="pc-steps" aria-label="Order steps" style={{ listStyle: 'none', padding: 0, margin: '0 0 18px' }}>
      {names.map((n, i) => (
        <li key={n} className={i + 1 === step ? 'pc-step-on' : i + 1 < step ? 'pc-step-done' : ''}
          aria-current={i + 1 === step ? 'step' : undefined} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <b>{i + 1 < step ? '✓' : i + 1}</b>{n}
          {i < names.length - 1 && <span aria-hidden="true" style={{ color: '#d1d5db' }}>—</span>}
        </li>
      ))}
    </ol>
  );
}

export default function CartPage() {
  const lines = useCart();
  const count = cartCount(lines);

  useEffect(() => {
    document.title = 'Your cart – BI Paints';
  }, []);

  return (
    <div className="pc-root pc-page-top">
      <div className="pc-container" style={{ paddingTop: 28 }}>
        <Steps step={1} />
        <div className="pc-page-head">
          <h1>Your cart</h1>
          {count > 0 && <p>{lines.length} {lines.length === 1 ? 'product' : 'products'} · {count} packs · {cartLitres(lines)} litres</p>}
        </div>

        {lines.length === 0 ? (
          <div className="pc-message">
            <ShoppingCart size={36} aria-hidden="true" style={{ margin: '0 auto 12px', color: '#9ca3af' }} />
            <strong>Your cart is empty</strong>
            Browse our enamels, epoxy and PU coatings, primers and thinners.
            <div>
              <a className="pc-btn pc-btn-dark" href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>Start shopping</a>
            </div>
          </div>
        ) : (
          <div className="pc-two-col">
            <div className="pc-box">
              {lines.map((line) => {
                const href = productPath(line.productSlug);
                const shade = shadeText(line);
                return (
                  <div key={line.sku} className="pc-line">
                    <LineImage line={line} />
                    <div>
                      <h3><a href={href} onClick={linkTo(href)}>{line.productName}</a></h3>
                      <div className="pc-line-meta">
                        {shade && (
                          <span>
                            <i className="pc-mini-swatch" style={{ background: line.shadeHex ?? '#e5e7eb' }} />
                            {shade}
                          </span>
                        )}
                        <span>{line.packLitres} L pack</span>
                        {line.twoPack && <span>Two-pack (with hardener)</span>}
                        <span>SKU {line.sku}</span>
                      </div>
                      <div className="pc-line-actions">
                        <QtyStepper small value={line.quantity} onChange={(n) => setQuantity(line.sku, n)}
                          label={`Packs of ${line.productName}`} />
                        <span className="pc-line-total">= <strong>{line.quantity * line.packLitres} L</strong></span>
                        <button type="button" className="pc-remove" onClick={() => removeFromCart(line.sku)}
                          aria-label={`Remove ${line.productName}${shade ? `, ${shade}` : ''} from cart`}>
                          <Trash2 size={15} aria-hidden="true" /> Remove
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <aside className="pc-box pc-box-pad pc-summary pc-sticky" aria-label="Order summary">
              <h2>Order summary</h2>
              <div className="pc-summary-row"><span>Products</span><strong>{lines.length}</strong></div>
              <div className="pc-summary-row"><span>Packs</span><strong>{count}</strong></div>
              <div className="pc-summary-row pc-summary-total"><span>Total quantity</span><strong>{cartLitres(lines)} litres</strong></div>
              <a className="pc-btn pc-btn-primary pc-btn-block" href={CHECKOUT_PATH} onClick={linkTo(CHECKOUT_PATH)}>
                Continue to delivery details <ArrowRight size={18} aria-hidden="true" />
              </a>
              <a className="pc-btn pc-btn-outline pc-btn-block" style={{ marginTop: 10 }} href={SHOP_LIST} onClick={linkTo(SHOP_LIST)}>
                Continue shopping
              </a>
              <p className="pc-summary-note">
                No payment online. After you send the request, our sales team sends you a quotation with price, GST and
                delivery charges.
              </p>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
