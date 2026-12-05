/**
 * useGoogleTranslate.ts — website-wide language state.
 *
 *   const { language, setLanguage, status, languages, isAvailable } = useGoogleTranslate();
 *
 * - One shared store (not per component), so every switcher on the page
 *   shows the same active language.
 * - The engine is loaded once, no matter how many components use the hook
 *   or how often React StrictMode re-runs effects.
 * - The choice is kept in localStorage + the engine's cookie, so it survives
 *   refresh and route changes.
 * - Keeps <html lang> and <html dir> (rtl for Urdu) in sync.
 * - If the engine is blocked/offline the site silently stays in English.
 *
 * The engine itself lives behind ./translateProvider.ts.
 */

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { LANGUAGES, SOURCE_LANGUAGE, TARGET_LANGUAGE_CODES, getLanguage, isSupportedLanguage } from "./languages";
import type { Language } from "./languages";
import { translateProvider } from "./translateProvider";

const STORAGE_KEY = "bi-language";
const ROUTE_CHANGE_EVENT = "bi:locationchange";
const REFRESH_DELAY_MS = 400;

/* ── Persistence ────────────────────────────────────────────── */

const readStored = (): string | null => {
  try {
    const code = window.localStorage.getItem(STORAGE_KEY);
    return isSupportedLanguage(code) ? code : null;
  } catch {
    return null;
  }
};

const writeStored = (code: string): void => {
  try {
    if (code === SOURCE_LANGUAGE) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* storage unavailable (private mode) — the cookie still persists the choice */
  }
};

/* ── Shared store ───────────────────────────────────────────── */

/**
 * status:
 *   "loading"      engine script is loading
 *   "ready"        engine loaded, page shows `language`
 *   "translating"  switching to `pending`
 *   "unavailable"  engine blocked/offline — English only
 */
export type TranslateStatus = "loading" | "ready" | "translating" | "unavailable";

interface TranslateState {
  language: string;
  pending: string | null;
  status: TranslateStatus;
}

let state: TranslateState = {
  language: SOURCE_LANGUAGE,
  pending: null,
  status: "loading",
};
const listeners = new Set<() => void>();

const setState = (patch: Partial<TranslateState>): void => {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
};
const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const getSnapshot = (): TranslateState => state;

const applyDocumentAttributes = (code: string): void => {
  const html = document.documentElement;
  html.lang = code;
  html.dir = getLanguage(code)?.dir === "rtl" ? "rtl" : "ltr";
};

let requestId = 0;

async function changeLanguage(code: string): Promise<void> {
  if (!isSupportedLanguage(code)) return;
  if (state.status === "unavailable" && code !== SOURCE_LANGUAGE) return;
  if (code === state.language && !state.pending) return;

  const id = ++requestId;
  setState({ pending: code, status: "translating" });
  try {
    await translateProvider.setLanguage(code);
    if (id !== requestId) return; // a newer click won
    writeStored(code);
    applyDocumentAttributes(code);
    setState({ language: code, pending: null, status: "ready" });
  } catch (err) {
    if (id !== requestId) return;
    if (import.meta.env.DEV) console.warn("[translate]", err);
    // Fail quietly: keep (or return to) English
    translateProvider.reset();
    writeStored(SOURCE_LANGUAGE);
    applyDocumentAttributes(SOURCE_LANGUAGE);
    setState({ language: SOURCE_LANGUAGE, pending: null, status: "ready" });
  }
}

/* ── One-time setup (guarded against StrictMode double effects) ── */

let started = false;

function watchRouteChanges(): void {
  // Works for React Router and the app's own pushState navigation alike
  for (const method of ["pushState", "replaceState"] as const) {
    const original = window.history[method];
    window.history[method] = function (this: History, ...args: Parameters<History["pushState"]>) {
      const result = original.apply(this, args);
      window.dispatchEvent(new Event(ROUTE_CHANGE_EVENT));
      return result;
    };
  }
  window.addEventListener("popstate", () => window.dispatchEvent(new Event(ROUTE_CHANGE_EVENT)));

  let timer: ReturnType<typeof setTimeout> | undefined;
  window.addEventListener(ROUTE_CHANGE_EVENT, () => {
    clearTimeout(timer);
    // Let the new page render, then make sure all of it is translated
    timer = setTimeout(() => {
      if (state.language !== SOURCE_LANGUAGE && state.status === "ready") translateProvider.refresh();
    }, REFRESH_DELAY_MS);
  });
}

function start(): void {
  if (started || typeof window === "undefined") return;
  started = true;

  const initial = translateProvider.getAppliedLanguage() || readStored() || SOURCE_LANGUAGE;
  const target = isSupportedLanguage(initial) ? initial : SOURCE_LANGUAGE;
  // Show the saved language (with a spinner) straight away while the engine loads
  if (target !== SOURCE_LANGUAGE) setState({ pending: target });

  translateProvider
    .init({ sourceLanguage: SOURCE_LANGUAGE, targetLanguages: TARGET_LANGUAGE_CODES })
    .then(() => {
      watchRouteChanges();
      setState({ status: "ready" });
      if (target !== SOURCE_LANGUAGE) changeLanguage(target);
    })
    .catch((err: unknown) => {
      if (import.meta.env.DEV)
        console.warn("[translate] engine unavailable, staying in English:", err instanceof Error ? err.message : err);
      translateProvider.reset();
      writeStored(SOURCE_LANGUAGE);
      applyDocumentAttributes(SOURCE_LANGUAGE);
      setState({ language: SOURCE_LANGUAGE, pending: null, status: "unavailable" });
    });
}

/* ── Hook ───────────────────────────────────────────────────── */

export interface UseGoogleTranslateResult {
  language: string;
  pendingLanguage: string | null;
  status: TranslateStatus;
  isTranslating: boolean;
  isAvailable: boolean;
  languages: readonly Language[];
  setLanguage: (code: string) => Promise<void>;
  /** Call after injecting content outside a route change, if it stays untranslated. */
  refresh: () => void;
}

export function useGoogleTranslate(): UseGoogleTranslateResult {
  const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

  useEffect(() => {
    start();
  }, []);

  const setLanguage = useCallback((code: string) => changeLanguage(code), []);
  const refresh = useCallback(() => {
    if (state.language !== SOURCE_LANGUAGE && state.status === "ready") translateProvider.refresh();
  }, []);

  return {
    language: snapshot.language,
    pendingLanguage: snapshot.pending,
    status: snapshot.status,
    isTranslating: snapshot.status === "translating" || (snapshot.status === "loading" && Boolean(snapshot.pending)),
    isAvailable: snapshot.status !== "unavailable",
    languages: LANGUAGES,
    setLanguage,
    /** Call after injecting content outside a route change, if it stays untranslated. */
    refresh,
  };
}
