/**
 * translateProvider.js — the adapter between the website and a translation engine.
 *
 * Pages and components never talk to an engine directly. They use
 * useGoogleTranslate() / useLanguage(), which only call the interface below.
 * To swap engines (self-hosted LibreTranslate, DeepL, a backend API, ...),
 * write a new provider object with the same shape and export it here.
 *
 * Provider interface
 * ------------------
 *   name: string
 *
 *   init({ sourceLanguage, targetLanguages }) => Promise<void>
 *     Load the engine once. Must be safe to call repeatedly (returns the
 *     same promise). Rejects if the engine is blocked / offline.
 *
 *   getAppliedLanguage() => string | null
 *     The language the engine will apply (or has applied) on page load,
 *     e.g. read from a cookie. null means "source language".
 *
 *   setLanguage(code) => Promise<void>
 *     Translate the page into `code` (or restore the original text when
 *     code === sourceLanguage). Resolves once the translation is visible.
 *     Rejects if it could not be applied — the caller falls back to English.
 *
 *   refresh() => void
 *     Re-translate content that changed after the last translation
 *     (called on route changes). No-op when showing the source language.
 *
 *   reset() => void
 *     Forget any persisted engine state (cookies etc.). Used when the
 *     engine failed to load so the next visit starts in English.
 */

import { googleTranslateProvider } from "./providers/googleTranslateProvider";

export const translateProvider = googleTranslateProvider;
