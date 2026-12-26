/**
 * colour.ts — the colour visualiser's backend calls.
 *
 *   GET  /api/shades                our real shades (on sale)
 *   GET  /api/shades/match          hex or code + filters -> exact | close | unavailable | none
 *   POST /api/colour-enquiries      "we don't have it, please check"
 *   /api/admin/...                  Colour Enquiries admin (same login as Careers admin)
 */

const API_URL = (import.meta.env.VITE_API_URL ?? '').replace(/\/+$/, '');
const TIMEOUT_MS = 90_000; // the free server may need up to a minute to wake up

export interface RealShade {
  code: string; // "9005"
  label: string; // "RAL 9005"
  name: string; // "Jet Black"
  hex: string;
  family: string; // "blues", "greys"…
}

export interface OfferVariant {
  sku: string;
  pack_litres: number;
  finish: string | null; // null = not recorded yet
  price_paise: number | null; // null = price on request
  in_stock: boolean | null; // null = stock is not checked (admin setting)
}

export interface Offer {
  shade: RealShade;
  delta_e: number;
  product: { slug: string; name: string; category: string; category_slug: string; two_pack: boolean };
  variants: OfferVariant[];
}

export interface ShadeSuggestion {
  shade: RealShade;
  delta_e: number;
  offers: Offer[];
}

export type MatchType = 'exact' | 'close' | 'unavailable' | 'none';

export interface MatchResult {
  match_type: MatchType;
  target: { hex: string | null; code: string | null };
  settings: { exact_max: number; close_max: number; require_stock: boolean };
  exact: { shade: RealShade; delta_e: number; offers: Offer[] } | null;
  suggestions: ShadeSuggestion[];
  same_shade_alternatives: Offer[];
  closest: { shade: RealShade; delta_e: number } | null;
  attributes_unconfirmed: boolean;
  reason?: string;
}

export interface MatchFilters {
  surface?: 'interior' | 'exterior';
  finish?: 'Matt' | 'Satin' | 'Gloss';
  pack?: number;
}

export class ColourApiError extends Error {
  status: number;
  fieldErrors: Record<string, string>;
  constructor(message: string, status: number, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fieldErrors = fieldErrors;
  }
}

const NETWORK = 'Could not reach the server. Please check your internet connection and try again.';

async function call<T>(path: string, init: RequestInit = {}, token?: string, signal?: AbortSignal): Promise<T> {
  if (!API_URL) throw new ColourApiError(NETWORK, 0);
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
  signal?.addEventListener('abort', () => controller.abort());
  const headers = new Headers(init.headers);
  if (init.body) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers, signal: controller.signal });
  } catch (e) {
    if (signal?.aborted) throw e; // a newer request replaced this one
    throw new ColourApiError(NETWORK, 0);
  } finally {
    window.clearTimeout(timer);
  }
  const data = await res.json().catch(() => ({}));
  if (res.ok) return data as T;
  const fields: Record<string, string> = {};
  if (Array.isArray(data.errors)) for (const e of data.errors) fields[e.field] = e.message;
  if (data.detail && typeof data.detail === 'object' && data.detail.field) fields[data.detail.field] = data.detail.message;
  const message =
    res.status === 422 ? 'Please correct the highlighted fields.'
      : res.status === 429 ? 'Too many requests. Please wait a few minutes and try again.'
        : res.status === 401 ? 'Please log in again.'
          : typeof data.detail === 'string' ? data.detail : 'Something went wrong on our side. Please try again.';
  throw new ColourApiError(message, res.status, fields);
}

export function getRealShades(signal?: AbortSignal): Promise<RealShade[]> {
  return call('/api/shades', {}, undefined, signal);
}

export function matchColour(target: { hex?: string; code?: string }, filters: MatchFilters, signal?: AbortSignal): Promise<MatchResult> {
  const q = new URLSearchParams();
  if (target.code) q.set('code', target.code);
  else if (target.hex) q.set('hex', target.hex.replace('#', ''));
  if (filters.surface) q.set('surface', filters.surface);
  if (filters.finish) q.set('finish', filters.finish);
  if (filters.pack) q.set('pack', String(filters.pack));
  return call(`/api/shades/match?${q}`, {}, undefined, signal);
}

export interface ColourEnquiryPayload {
  submission_id: string;
  hex: string;
  search_text?: string;
  room?: 'living' | 'bedroom' | 'exterior';
  surface?: 'interior' | 'exterior';
  finish?: 'Matt' | 'Satin' | 'Gloss';
  pack_litres?: number;
  match_type?: MatchType;
  name: string;
  phone: string;
  city: string;
  email?: string;
  quantity?: string;
  message?: string;
  website: string; // honeypot, always ""
}

export function sendColourEnquiry(payload: ColourEnquiryPayload): Promise<{ reference: string; message: string }> {
  return call('/api/colour-enquiries', { method: 'POST', body: JSON.stringify(payload) });
}

// --------------------------------------------------------------------- admin
export const ENQUIRY_STATUSES = ['New', 'Contacted', 'Available', 'Not Possible', 'Closed'] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export interface ColourEnquiry {
  id: number;
  reference: string;
  status: EnquiryStatus;
  hex: string;
  search_text: string | null;
  room: string | null;
  surface: string | null;
  finish: string | null;
  pack_litres: number | null;
  match_type: string | null;
  closest_shade_code: string | null;
  closest_shade_name: string | null;
  delta_e: number | null;
  name: string;
  phone: string;
  city: string;
  email: string | null;
  quantity: string | null;
  message: string | null;
  notes: string | null;
  assigned_to: string | null;
  created_at: string;
}

export interface RequestedColour {
  hex: string;
  count: number;
  last: string;
  searches: string[];
  closest_shade_code: string | null;
  closest_shade_name: string | null;
  delta_e: number | null;
}

export interface MatchSettings {
  exact_max: number;
  close_max: number;
  require_stock: boolean;
}

export const adminColour = {
  list: (token: string, status?: string, q?: string) => {
    const p = new URLSearchParams();
    if (status) p.set('status', status);
    if (q) p.set('q', q);
    return call<ColourEnquiry[]>(`/api/admin/colour-enquiries?${p}`, {}, token);
  },
  update: (token: string, id: number, change: Partial<Pick<ColourEnquiry, 'status' | 'notes' | 'assigned_to'>>) =>
    call<ColourEnquiry>(`/api/admin/colour-enquiries/${id}`, { method: 'PATCH', body: JSON.stringify(change) }, token),
  report: (token: string) => call<RequestedColour[]>('/api/admin/colour-enquiries/report', {}, token),
  getSettings: (token: string) => call<MatchSettings>('/api/admin/settings/colour-match', {}, token),
  putSettings: (token: string, s: MatchSettings) =>
    call<MatchSettings>('/api/admin/settings/colour-match', { method: 'PUT', body: JSON.stringify(s) }, token),
};
