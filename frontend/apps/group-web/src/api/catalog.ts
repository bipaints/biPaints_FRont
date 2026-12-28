/**
 * catalog.ts — read the BI Paints product catalogue from the backend.
 *
 *   GET /api/v1/store/bi-paints/categories
 *   GET /api/v1/store/bi-paints/products
 *   GET /api/v1/store/bi-paints/products/{slug}
 *
 * Public, read-only, no login. The API address comes from VITE_API_URL
 * (same as the Contact form and Careers).
 */

export interface CatalogCategory {
  slug: string;
  name: string;
  product_count: number;
}

export interface CatalogShade {
  code: string; // "9005"
  label: string; // "RAL 9005"
  name: string | null; // "Jet Black"
  hex: string | null; // swatch colour, when known
}

export interface CatalogVariant {
  sku: string;
  pack_litres: number;
  shade: CatalogShade | null; // null = no colour (thinners, clear varnish)
  in_stock: boolean;
  two_pack: boolean;
}

export interface CatalogProduct {
  slug: string;
  name: string;
  category: { slug: string; name: string };
  shade_count: number;
  pack_sizes: number[];
  in_stock: boolean;
  two_pack: boolean;
}

export interface CatalogProductDetail extends CatalogProduct {
  description: string | null;
  variants: CatalogVariant[];
}

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const BUSINESS = 'bi-paints';
// Render free "sleeps" after 15 min idle; waking up can take ~1 minute.
const TIMEOUT_MS = 90_000;

/** Thrown when the catalogue cannot be loaded. status 0 = network problem. */
export class CatalogError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  if (!API_URL) throw new CatalogError('VITE_API_URL is not set', 0);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  signal?.addEventListener('abort', () => controller.abort());
  try {
    const res = await fetch(`${API_URL}/api/v1/store/${BUSINESS}${path}`, { signal: controller.signal });
    if (!res.ok) throw new CatalogError(`HTTP ${res.status}`, res.status);
    return (await res.json()) as T;
  } catch (e) {
    if (e instanceof CatalogError) throw e;
    throw new CatalogError('Could not reach the server', 0);
  } finally {
    window.clearTimeout(timer);
  }
}

export function getCategories(signal?: AbortSignal): Promise<CatalogCategory[]> {
  return getJson('/categories', signal);
}

/** All products, or only those matching a search (name, shade like "RAL 9005" / "jet black", or SKU). */
export function getProducts(search = '', signal?: AbortSignal): Promise<CatalogProduct[]> {
  const q = search.trim();
  return getJson(q ? `/products?q=${encodeURIComponent(q)}` : '/products', signal);
}

export function getProduct(slug: string, signal?: AbortSignal): Promise<CatalogProductDetail> {
  return getJson(`/products/${encodeURIComponent(slug)}`, signal);
}

// ===========================================================================
// ORDER REQUEST (cart + delivery address)
// ===========================================================================

export interface QuoteRequestPayload {
  name: string;
  phone: string;
  email: string;
  company?: string;
  gstin?: string;
  address_line1: string;
  address_line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  notes?: string;
  items: { sku: string; quantity: number }[];
  website: string; // honeypot, always ""
}

export interface QuoteRequestResult {
  reference: string;
  message: string;
}

/** Problem sending the order. fieldErrors maps form field -> message (from 422). */
export class QuoteError extends Error {
  status: number;
  fieldErrors: Record<string, string>;
  unavailableSkus: string[];
  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}, unavailableSkus: string[] = []) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
    this.unavailableSkus = unavailableSkus;
  }
}

export async function sendQuoteRequest(payload: QuoteRequestPayload): Promise<QuoteRequestResult> {
  const network = 'Could not reach the server. Please check your internet connection and try again.';
  if (!API_URL) throw new QuoteError(network, 0);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/store/${BUSINESS}/quote-requests`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    throw new QuoteError(network, 0);
  } finally {
    window.clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as QuoteRequestResult;

  if (res.status === 422 && Array.isArray(data.errors)) {
    const fields: Record<string, string> = {};
    for (const err of data.errors) fields[err.field] = err.message;
    throw new QuoteError('Please correct the highlighted fields.', 422, fields);
  }
  if (res.status === 409 && data.detail && typeof data.detail === 'object') {
    throw new QuoteError(data.detail.message, 409, {}, data.detail.skus ?? []);
  }
  if (res.status === 429) {
    throw new QuoteError('Too many requests from your network. Please wait a few minutes and try again.', 429);
  }
  throw new QuoteError('Something went wrong on our side. Please try again, or call us.', res.status);
}

// ===========================================================================
// SHADE STUDIO ENQUIRY
// ===========================================================================

export interface ShadeEnquiryPayload {
  name: string;
  phone: string;
  city: string;
  message?: string;
  shade_code: string;
  shade_name: string;
  shade_hex: string;
  finish: 'Matt' | 'Satin' | 'Gloss';
  pack_litres: number;
  website: string; // honeypot, always ""
}

/** Send "Enquire about this shade". Errors are QuoteError (same shapes). */
export async function sendShadeEnquiry(payload: ShadeEnquiryPayload): Promise<QuoteRequestResult> {
  const network = 'Could not reach the server. Please check your internet connection and try again.';
  if (!API_URL) throw new QuoteError(network, 0);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/store/${BUSINESS}/shade-enquiries`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    throw new QuoteError(network, 0);
  } finally {
    window.clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as QuoteRequestResult;
  if (res.status === 422 && Array.isArray(data.errors)) {
    const fields: Record<string, string> = {};
    for (const err of data.errors) fields[err.field] = err.message;
    throw new QuoteError('Please correct the highlighted fields.', 422, fields);
  }
  if (res.status === 429) throw new QuoteError('Too many requests from your network. Please wait a few minutes and try again.', 429);
  if (res.status === 404) throw new QuoteError('This form is not available yet. Please call us instead.', 404);
  throw new QuoteError('Something went wrong on our side. Please try again, or call us.', res.status);
}

// ===========================================================================
// BULK / B2B QUOTE (/ecommerce "Request a bulk quote", any of the six businesses)
// ===========================================================================

/** Business keys accepted by POST /api/v1/bulk-quotes (same as BUSINESS_ROUTES keys). */
export type BulkBusinessKey = 'paints' | 'modular' | 'electronics' | 'agriculture' | 'homeopathy' | 'engineering';

export interface BulkQuotePayload {
  company: string;
  gstin: string | null;
  business: BulkBusinessKey;
  requirement: string;
  quantity: string;
  name: string;
  city: string;
  phone: string;
  email: string;
  website: string; // honeypot, always ""
}

export async function sendBulkQuote(payload: BulkQuotePayload): Promise<QuoteRequestResult> {
  const network = 'Could not reach the server. Please check your internet connection and try again.';
  if (!API_URL) throw new QuoteError(network, 0);

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res: Response;
  try {
    res = await fetch(`${API_URL}/api/v1/bulk-quotes`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
  } catch {
    throw new QuoteError(network, 0);
  } finally {
    window.clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as QuoteRequestResult;

  if (res.status === 422 && Array.isArray(data.errors)) {
    const fields: Record<string, string> = {};
    for (const err of data.errors) fields[err.field] = err.message;
    throw new QuoteError('Please correct the highlighted fields.', 422, fields);
  }
  if (res.status === 429) {
    throw new QuoteError('Too many requests from your network. Please wait a few minutes and try again.', 429);
  }
  throw new QuoteError('Something went wrong on our side. Please try again, or call us.', res.status);
}
