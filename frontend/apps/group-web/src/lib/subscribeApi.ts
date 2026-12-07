/**
 * subscribeApi.ts — sends the Subscribe / Contact form to the FastAPI backend.
 *
 * The API address comes from the VITE_API_URL environment variable:
 *   - local:   frontend/apps/group-web/.env.local  ->  VITE_API_URL=http://localhost:8000
 *   - Netlify: Site settings -> Environment variables -> VITE_API_URL
 * Vite bakes the value into the build, so after changing it on Netlify you
 * must trigger a new deploy.
 */

export interface SubscribePayload {
  name: string;
  email: string;
  phone?: string;
  city?: string;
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

// Remove a trailing "/" so we never build "https://api.x.com//api/subscribe".
const API_URL = (import.meta.env.VITE_API_URL ?? "").replace(/\/+$/, "");

// Render's free plan "sleeps" after 15 min idle; the first request can take
// ~50 s while it wakes up. So we wait up to 60 s before giving up.
const TIMEOUT_MS = 60_000;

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

    // Our API always answers JSON: { success, message, errors? }.
    const data = (await response.json().catch(() => ({}))) as {
      success?: boolean;
      message?: string;
      errors?: FieldError[];
    };

    if (response.ok && data.success) {
      return { ok: true, message: data.message ?? "Thank you!", fieldErrors: [] };
    }

    const fieldErrors = data.errors ?? [];
    // For 422 show the first concrete problem ("Email: value is not a valid email address").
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
