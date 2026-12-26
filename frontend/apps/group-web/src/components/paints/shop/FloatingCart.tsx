/**
 * FloatingCart — the cart button on every BI Paints page (the site header is
 * the only navbar, so the cart floats bottom-right instead of a second bar).
 * Hidden while the cart is empty; `raised` lifts it above a sticky buy bar.
 */

import { ShoppingCart } from 'lucide-react';
import { cartCount, useCart } from './cart';
import { CART_PATH, linkTo } from './navigation';

export default function FloatingCart({ raised = false }: { raised?: boolean }) {
  const count = cartCount(useCart());
  if (count === 0) return null;
  return (
    <a href={CART_PATH} onClick={linkTo(CART_PATH)} className={`bi-floatcart ${raised ? 'is-raised' : ''}`}
      aria-label={`View cart, ${count} ${count === 1 ? 'pack' : 'packs'}`}>
      <ShoppingCart size={20} aria-hidden="true" />
      <span className="bi-floatcart-label">Cart</span>
      <span className="bi-floatcart-count">{count}</span>
    </a>
  );
}
