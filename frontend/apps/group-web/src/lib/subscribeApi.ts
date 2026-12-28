/**
 * subscribeApi.ts — types + the one function that sends the Contact form to
 * the FastAPI backend (POST /api/subscribe).
 *
 * The API address comes from the VITE_API_URL environment variable:
 *   - local:   .env.local       ->  VITE_API_URL=http://localhost:8000 (or the Render URL)
 *   - Netlify: .env.production  ->  the Render URL (can be overridden in Netlify settings)
 * Vite bakes the value into the build, so a change needs a new build/deploy.
 */

/**
 * Options of the "Choose a topic" dropdown.
 * `as const` turns this into a readonly tuple of exact strings, so
 * EnquiryType below is the union "Paints & Coatings" | ... | "Career" | "Other".
 * Must match EnquiryType in backend/app/schemas.py.
 */
export const ENQUIRY_TYPES = [
  "Paints & Coatings",
  "Modular & Interiors",
  "Electronics & Appliances",
  "Agriculture",
  "Homeopathic",
  "Engineering",
  "Career",
  "Other",
] as const;

export type EnquiryType = (typeof ENQUIRY_TYPES)[number];

export const CAREER: EnquiryType = "Career";

/** Type guard: turns a plain string (e.g. from a <select>) into an EnquiryType. */
export function isEnquiryType(value: string): value is EnquiryType {
  return (ENQUIRY_TYPES as readonly string[]).includes(value);
}

/** Exactly what the backend expects (field names match the Pydantic model). */
export interface SubscribePayload {
  name: string;
  email: string;
  /** Indian mobile, normalised to +91XXXXXXXXXX */
  phone: string;
  city: string;
  enquiry_type?: EnquiryType;
  /** Only sent for Career enquiries */
  position?: string;
  /** The visitor's message (email body) */
  query: string;
  /** Honeypot — must stay empty for real visitors. */
  website?: string;
}

export interface FieldError {
  field: string;
  message: string;
}

export interface SubscribeResult {
  ok: boolean;
  /** Message to show the visitor. */
  message: string;
  /** Per-field problems from a 422 response (empty otherwise). */
  fieldErrors: FieldError[];
}

/** Shape of every JSON answer from our API. */
interface ApiResponse {
  success?: boolean;
  message?: string;
  errors?: FieldError[];
}

// Remove a trailing "/" so we never build "https://api.x.com//api/subscribe".
const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

// Render's free plan "sleeps" after 15 min idle; the first request can take
// ~50-60 s while it wakes up. So we wait up to 90 s before giving up.
const TIMEOUT_MS = 90_000;

let warmedUp = false;

/**
 * Wake the backend up in the background (fire-and-forget GET /health).
 *
 * Called when the contact form appears on the page. A sleeping free server
 * needs ~1 minute to start; the visitor needs about as long to fill the form,
 * so by the time they press "Send" the server is usually awake.
 * Runs at most once per page load and never shows errors.
 */
export function warmUpApi(): void {
  if (warmedUp || !API_URL) return;
  warmedUp = true;
  // "no-cors": we don't need to read the answer, we only want the server to wake up.
  fetch(`${API_URL}/health`, { mode: "no-cors", cache: "no-store" }).catch(() => {
    /* ignore: this is only a wake-up call */
  });
}

const NETWORK_ERROR =
  "Could not reach the server. Please check your internet connection and try again, or email us at info@bipaints.com.";

export async function submitSubscribe(payload: SubscribePayload): Promise<SubscribeResult> {
  if (!API_URL) {
    // Shows up in the browser console if VITE_API_URL was forgotten.
    console.error("[subscribe] VITE_API_URL is not set — see frontend/apps/group-web/.env.example");
    return { ok: false, message: NETWORK_ERROR, fieldErrors: [] };
  }

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    const response = await fetch(`${API_URL}/api/subscribe`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    const data: ApiResponse = await response.json().catch((): ApiResponse => ({}));

    if (response.ok && data.success) {
      return { ok: true, message: data.message ?? "Thank you!", fieldErrors: [] };
    }

    const fieldErrors = data.errors ?? [];
    // For 422 show the first concrete problem ("Phone: Enter a valid ...").
    const firstField = fieldErrors[0];
    const message = firstField
      ? `${capitalize(firstField.field)}: ${firstField.message}`
      : (data.message ?? "Something went wrong. Please try again.");
    return { ok: false, message, fieldErrors };
  } catch {
    // Network down, CORS blocked, or timeout (AbortError).
    return { ok: false, message: NETWORK_ERROR, fieldErrors: [] };
  } finally {
    window.clearTimeout(timer);
  }
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
