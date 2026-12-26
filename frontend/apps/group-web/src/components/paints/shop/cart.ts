/**
 * cart.ts — the shopping cart, saved in the browser (localStorage) so it
 * survives a page refresh. Any component can read it with useCart().
 *
 * One line = one SKU (product + shade + pack size) with a quantity of packs.
 */

import { useSyncExternalStore } from 'react';

export interface CartLine {
  sku: string;
  productSlug: string;
  productName: string;
  categorySlug: string;
  shadeLabel: string | null; // "RAL 9005"
  shadeName: string | null; // "Jet Black"
  shadeHex: string | null;
  packLitres: number;
  twoPack: boolean;
  quantity: number; // number of packs (drums)
}

export const MAX_QTY = 500; // same limit as the backend
const KEY = 'bi-paints-cart-v1';
const EVENT = 'bi:cart-changed';

function read(): CartLine[] {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

let cache: CartLine[] = typeof window === 'undefined' ? [] : read();

function write(lines: CartLine[]): void {
  cache = lines;
  try {
    localStorage.setItem(KEY, JSON.stringify(lines));
  } catch {
    /* private mode / storage full: the cart still works until refresh */
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      cache = read(); // cart changed in another tab
      onChange();
    }
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useCart(): CartLine[] {
  return useSyncExternalStore(subscribe, () => cache, () => cache);
}

const clamp = (n: number) => Math.min(MAX_QTY, Math.max(1, Math.round(n) || 1));

export function addToCart(line: CartLine): void {
  const existing = cache.find((l) => l.sku === line.sku);
  write(
    existing
      ? cache.map((l) => (l.sku === line.sku ? { ...l, quantity: clamp(l.quantity + line.quantity) } : l))
      : [...cache, { ...line, quantity: clamp(line.quantity) }],
  );
}

export function setQuantity(sku: string, quantity: number): void {
  write(cache.map((l) => (l.sku === sku ? { ...l, quantity: clamp(quantity) } : l)));
}

export function removeFromCart(sku: string): void {
  write(cache.filter((l) => l.sku !== sku));
}

export function clearCart(): void {
  write([]);
}

export const cartCount = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity, 0);
export const cartLitres = (lines: CartLine[]) => lines.reduce((n, l) => n + l.quantity * l.packLitres, 0);
