/**
 * googleTranslateProvider.js — translateProvider implementation backed by the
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

const SCRIPT_ID = "google-translate-script";
const SCRIPT_SRC = "https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit";
const ELEMENT_ID = "google_translate_element";
const COOKIE_NAME = "googtrans";

const LOAD_TIMEOUT_MS = 15000;
const COMBO_TIMEOUT_MS = 5000;
const APPLY_TIMEOUT_MS = 10000;

let sourceLanguage = "en";
let loadPromise = null; // module-level: survives StrictMode double effects & remounts

/* ── Cookie helpers ─────────────────────────────────────────── */

const cookieDomains = () => {
  const host = window.location.hostname;
  // host-only cookie + ".example.com" (and ".www.example.com") variants
  const domains = [null];
  if (host && host !== "localhost" && !/^[\d.]+$/.test(host)) {
    domains.push(`.${host}`);
    const parts = host.split(".");
    if (parts.length > 2) domains.push(`.${parts.slice(-2).join(".")}`);
  }
  return domains;
};

const writeCookie = (value, expires) => {
  for (const domain of cookieDomains()) {
    document.cookie =
      `${COOKIE_NAME}=${value}; path=/; expires=${expires}; SameSite=Lax` + (domain ? `; domain=${domain}` : "");
  }
};

const setCookie = (code) => {
  const oneYear = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toUTCString();
  writeCookie(`/${sourceLanguage}/${code}`, oneYear);
};

const clearCookie = () => writeCookie("", "Thu, 01 Jan 1970 00:00:00 GMT");

const readCookie = () => {
  const match = document.cookie.match(/(?:^|;\s*)googtrans=([^;]*)/);
  if (!match) return null;
  const code = decodeURIComponent(match[1]).split("/").pop();
  return code && code !== sourceLanguage ? code : null;
};

/* ── DOM helpers ────────────────────────────────────────────── */

const getCombo = () => document.querySelector(`#${ELEMENT_ID} select.goog-te-combo`);

const ensureMountElement = () => {
  // Normally rendered once by the root layout (App.jsx); create it as a fallback.
  let el = document.getElementById(ELEMENT_ID);
  if (!el) {
    el = document.createElement("div");
    el.id = ELEMENT_ID;
    el.setAttribute("aria-hidden", "true");
    document.body.appendChild(el);
  }
  return el;
};

const waitFor = (check, timeoutMs, interval = 100) =>
  new Promise((resolve) => {
    const started = Date.now();
    const tick = () => {
      const result = check();
      if (result) return resolve(result);
      if (Date.now() - started >= timeoutMs) return resolve(null);
      setTimeout(tick, interval);
    };
    tick();
  });

const isTranslated = () => /\btranslated-(ltr|rtl)\b/.test(document.documentElement.className);

/** Resolves when Google marks <html> as translated into `code`. */
const waitForApplied = (code) =>
  new Promise((resolve, reject) => {
    const html = document.documentElement;
    const done = () => isTranslated() && (html.lang || "").toLowerCase().startsWith(code.toLowerCase());
    if (done()) return resolve();

    const observer = new MutationObserver(() => {
      if (done()) finish(true);
    });
    const timer = setTimeout(() => finish(isTranslated()), APPLY_TIMEOUT_MS);

    function finish(ok) {
      observer.disconnect();
      clearTimeout(timer);
      ok ? resolve() : reject(new Error(`Translation to "${code}" was not applied`));
    }
    observer.observe(html, { attributes: true, attributeFilter: ["class", "lang"] });
  });

const fireChange = (combo, code) => {
  combo.value = code;
  combo.dispatchEvent(new Event("change", { bubbles: true }));
};

/** Ask Google to show the original text without reloading. */
const restoreOriginal = () => {
  // 1. The (hidden) banner iframe has a "Show original" button
  for (const frame of document.querySelectorAll("iframe.skiptranslate, iframe.goog-te-banner-frame")) {
    try {
      const btn = frame.contentDocument?.querySelector('[id$=".restore"], button[id*="restore"]');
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

export const googleTranslateProvider = {
  name: "google-website-translator",

  init({ sourceLanguage: source = "en", targetLanguages = [] } = {}) {
    sourceLanguage = source;
    if (loadPromise) return loadPromise;

    loadPromise = new Promise((resolve, reject) => {
      if (typeof window === "undefined") return reject(new Error("No window"));
      ensureMountElement();

      const timer = setTimeout(() => reject(new Error("Google Translate timed out")), LOAD_TIMEOUT_MS);

      window.googleTranslateElementInit = () => {
        try {
          ensureMountElement();
          new window.google.translate.TranslateElement(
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
      return new Promise(() => {});
    }

    setCookie(code);
    const combo = await waitFor(getCombo, COMBO_TIMEOUT_MS);
    if (!combo) {
      // Widget not ready yet — Google applies the cookie on the next load
      window.location.reload();
      return new Promise(() => {});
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
