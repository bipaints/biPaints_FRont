/**
 * googleTranslateProvider.ts — translateProvider implementation backed by the
 * free Google Translate Website Element (no API key).
 *
 * How it works
 * - element.js is injected once and builds a hidden <select class="goog-te-combo">
 *   inside #google_translate_element.
 * - Choosing a language = writing the `googtrans` cookie (/en/<code>) and
 *   firing a `change` event on that hidden select. Google then rewrites the
 *   DOM text in place and watches for new content.
 * - On page load Google reads the cookie itself, so the language survives refresh.
 */

import type { TranslateProvider } from "../translateProvider";

const SCRIPT_ID = "google-translate-script";
const SCRIPT_SRC = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
const ELEMENT_ID = "google_translate_element";
const COOKIE_NAME = "googtrans";

const LOAD_TIMEOUT_MS = 15000;
const COMBO_TIMEOUT_MS = 5000;
const APPLY_TIMEOUT_MS = 10000;

let sourceLanguage = "en";
let loadPromise: Promise<void> | null = null; // module-level: survives StrictMode double effects & remounts

/* ── Cookie helpers ─────────────────────────────────────────── */

const cookieDomains = () => {
  const host = window.location.hostname;
  // host-only cookie + ".example.com" (and ".www.example.com") variants
  const domains: (string | null)[] = [null];
  if (host && host !== "localhost" && !/^[\d.]+$/.test(host)) {
    domains.push(`.${host}`);
    const parts = host.split(".");
    if (parts.length > 2) domains.push(`.${parts.slice(-2).join(".")}`);
  }
  return domains;
};

const writeCookie = (value: string, expires: string): void => {
  for (const domain of cookieDomains()) {
    document.cookie =
      `${COOKIE_NAME}=${value}; path=/; expires=${expires}; SameSite=Lax` + (domain ? `; domain=${domain}` : "");
  }
};

const setCookie = (code: string): void => {
  const oneYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
  writeCookie(`/${sourceLanguage}/${code}`, oneYear);
};

const clearCookie = () => writeCookie("", "Thu, 01 Jan 1970 00:00:00 GMT");

const readCookie = (): string | null => {
  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]*)/);
  if (!match) return null;
  const code = decodeURIComponent(match[1] ?? "").split("/").pop();
  return code && code !== sourceLanguage ? code : null;
};

/* ── DOM helpers ────────────────────────────────────────────── */

const getCombo = (): HTMLSelectElement | null =>
  document.querySelector<HTMLSelectElement>(`#${ELEMENT_ID} select.goog-te-combo`);

const ensureMountElement = (): HTMLElement => {
  // Normally rendered once by the root layout (App.tsx); create it as a fallback.
  let el = document.getElementById(ELEMENT_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = ELEMENT_ID;
    el.setAttribute("aria-hidden", "true");
    document.body.appendChild(el);
  }
  return el;
};

/** Polls `check` until it returns a truthy value (resolved) or the timeout passes (resolves null). */
const waitFor = <T>(check: () => T, timeoutMs: number, interval = 100): Promise<NonNullable<T> | null> =>
  new Promise((resolve) => {
    const started = Date.now();
    const tick = (): void => {
      const result = check();
      if (result) return resolve(result as NonNullable<T>);
      if (Date.now() - started >= timeoutMs) return resolve(null);
      setTimeout(tick, interval);
    };
    tick();
  });

const isTranslated = (): boolean => /\btranslated-(ltr|rtl)\b/.test(document.documentElement.className);

/** Resolves when Google marks <html> as translated into `code`. */
const waitForApplied = (code: string): Promise<void> =>
  new Promise<void>((resolve, reject) => {
    const html = document.documentElement;
    const done = () => isTranslated() && (html.lang || "").toLowerCase().startsWith(code.toLowerCase());
    if (done()) return resolve();

    const observer = new MutationObserver(() => {
      if (done()) finish(true);
    });
    const timer = setTimeout(() => finish(isTranslated()), APPLY_TIMEOUT_MS);

    function finish(ok: boolean): void {
      observer.disconnect();
      clearTimeout(timer);
      if (ok) resolve();
      else reject(new Error(`Translation to "${code}" was not applied`));
    }
    observer.observe(html, { attributes: true, attributeFilter: ["class", "lang"] });
  });

const fireChange = (combo: HTMLSelectElement, code: string): void => {
  combo.value = code;
  combo.dispatchEvent(new Event("change", { bubbles: true }));
};

/** Ask Google to show the original text without reloading. */
const restoreOriginal = (): boolean => {
  // 1. The (hidden) banner iframe has a "Show original" button
  for (const frame of document.querySelectorAll<HTMLIFrameElement>("iframe.skiptranslate, iframe.goog-te-banner-frame")) {
    try {
      const btn = frame.contentDocument?.querySelector<HTMLElement>('[id$=".restore"], button[id*="restore"]');
      if (btn) {
        btn.click();
        return true;
      }
    } catch {
      /* cross-origin frame — try the next option */
    }
  }
  // 2. Selecting the source language in the combo, when Google offers it
  const combo = getCombo();
  if (combo && [...combo.options].some((o) => o.value === sourceLanguage)) {
    fireChange(combo, sourceLanguage);
    return true;
  }
  return false;
};

/* ── Provider ───────────────────────────────────────────────── */

export const googleTranslateProvider: TranslateProvider = {
  name: "google-website-translator",

  init({ sourceLanguage: source = "en", targetLanguages = [] } = {}) {
    sourceLanguage = source;
    if (loadPromise) return loadPromise;

    loadPromise = new Promise<void>((resolve, reject) => {
      if (typeof window === "undefined") return reject(new Error("No window"));
      ensureMountElement();

      const timer = setTimeout(() => reject(new Error("Google Translate timed out")), LOAD_TIMEOUT_MS);

      window.googleTranslateElementInit = () => {
        try {
          ensureMountElement();
          const TranslateElement = window.google?.translate?.TranslateElement;
          if (!TranslateElement) throw new Error("Google Translate loaded without TranslateElement");
          new TranslateElement(
            {
              pageLanguage: sourceLanguage,
              includedLanguages: targetLanguages.join(","),
              autoDisplay: false,
            },
            ELEMENT_ID
          );
          clearTimeout(timer);
          resolve();
        } catch (err) {
          clearTimeout(timer);
          reject(err);
        }
      };

      if (window.google?.translate?.TranslateElement) {
        window.googleTranslateElementInit();
        return;
      }
      if (document.getElementById(SCRIPT_ID)) return; // already requested; callback will fire

      const script = document.createElement("script");
      script.id = SCRIPT_ID;
      script.src = SCRIPT_SRC;
      script.async = true;
      script.onerror = () => {
        clearTimeout(timer);
        reject(new Error("Google Translate script blocked or offline"));
      };
      document.body.appendChild(script);
    });

    return loadPromise;
  },

  getAppliedLanguage() {
    return readCookie();
  },

  async setLanguage(code) {
    if (code === sourceLanguage) {
      clearCookie();
      if (!isTranslated()) return;
      if (restoreOriginal()) {
        await waitFor(() => !isTranslated(), 3000);
        if (!isTranslated()) return;
      }
      // Last resort: cookie is cleared, so a reload shows the original page
      window.location.reload();
      return new Promise<void>(() => {});
    }

    setCookie(code);
    const combo = await waitFor(getCombo, COMBO_TIMEOUT_MS);
    if (!combo) {
      // Widget not ready yet — Google applies the cookie on the next load
      window.location.reload();
      return new Promise<void>(() => {});
    }
    // Google fills the <select> options a moment after creating it.
    // An unsupported code never appears; waitForApplied then times out and rejects.
    await waitFor(() => [...combo.options].some((o) => o.value === code), COMBO_TIMEOUT_MS);

    fireChange(combo, code);
    // The first change after load is sometimes ignored by Google — nudge once more
    const retry = setTimeout(() => {
      if (!isTranslated()) fireChange(combo, code);
    }, 1500);
    try {
      await waitForApplied(code);
    } finally {
      clearTimeout(retry);
    }
  },

  refresh() {
    const code = readCookie();
    const combo = getCombo();
    if (code && combo) fireChange(combo, code);
  },

  reset() {
    clearCookie();
  },
};
