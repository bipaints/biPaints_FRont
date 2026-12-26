/**
 * navigation.ts — moving between the shop pages without reloading.
 *
 *   /products/paints               Shade Studio (decorative colours)
 *   /products/paints/shop          industrial product list
 *   /products/paints/{slug}        one product
 *   /products/paints/cart          cart
 *   /products/paints/checkout      delivery address + send
 *
 * App.tsx shows the Paints page for every /products/paints/... address.
 * Inside it we read the address bar ourselves (useShopPath).
 */

import { useSyncExternalStore, type MouseEvent } from 'react';

export const SHOP_ROOT = '/products/paints';
export const SHOP_LIST = `${SHOP_ROOT}/shop`;
const NAV_EVENT = 'bi:shop-navigate';

export type ShopView =
  | { page: 'studio' }
  | { page: 'list' }
  | { page: 'product'; slug: string }
  | { page: 'cart' }
  | { page: 'checkout' };

export function parseShopPath(pathname: string): ShopView {
  const rest = pathname.toLowerCase().replace(/\/+$/, '').slice(SHOP_ROOT.length).replace(/^\//, '');
  if (!rest) return { page: 'studio' };
  if (rest === 'shop') return { page: 'list' };
  if (rest === 'cart') return { page: 'cart' };
  if (rest === 'checkout') return { page: 'checkout' };
  return { page: 'product', slug: decodeURIComponent(rest.split('/')[0] ?? '') };
}

export const productPath = (slug: string) => `${SHOP_ROOT}/${encodeURIComponent(slug)}`;
export const CART_PATH = `${SHOP_ROOT}/cart`;
export const CHECKOUT_PATH = `${SHOP_ROOT}/checkout`;

function subscribe(onChange: () => void) {
  window.addEventListener('popstate', onChange);
  window.addEventListener(NAV_EVENT, onChange);
  return () => {
    window.removeEventListener('popstate', onChange);
    window.removeEventListener(NAV_EVENT, onChange);
  };
}

/** The current address (re-renders when it changes). */
export function useShopPath(): string {
  return useSyncExternalStore(subscribe, () => window.location.pathname);
}

/** Go to another shop page. Also tells App.tsx (it listens to popstate). */
export function navigate(path: string): void {
  if (window.location.pathname !== path) window.history.pushState(null, '', path);
  window.dispatchEvent(new Event(NAV_EVENT));
  window.dispatchEvent(new PopStateEvent('popstate'));
  window.scrollTo({ top: 0 });
}

/**
 * onClick for <a href> links inside the shop: normal click = no reload,
 * Ctrl/Cmd/middle click = open in a new tab as usual.
 */
export function linkTo(path: string) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation(); // App.tsx's own link handler does not need to see it
    navigate(path);
  };
}

/** Go to "/path#section": opens the page if needed, then scrolls to the section. */
export function goToSection(href: string): void {
  const [path, hash] = href.split('#') as [string, string | undefined];
  const scroll = () => {
    if (!hash) return;
    const el = document.getElementById(hash);
    if (!el) return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };
  if (path && window.location.pathname.replace(/\/$/, '') !== path) {
    navigate(path);
    window.setTimeout(scroll, 120); // let the page render first
  } else {
    scroll();
  }
}

/** onClick for section links (Colours, Calculator…) in the store bar. */
export function sectionLink(href: string) {
  return (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    e.stopPropagation();
    goToSection(href);
  };
}
