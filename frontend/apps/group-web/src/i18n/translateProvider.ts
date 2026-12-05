/**
 * translateProvider.ts — the adapter between the website and a translation engine.
 *
 * Pages and components never talk to an engine directly. They use
 * useGoogleTranslate() / useLanguage(), which only call the interface below.
 * To swap engines (self-hosted LibreTranslate, DeepL, a backend API, ...),
 * write a new object implementing `TranslateProvider` and export it here.
 */

import { googleTranslateProvider } from "./providers/googleTranslateProvider";

export interface TranslateProviderInitOptions {
  sourceLanguage?: string;
  targetLanguages?: string[];
}

export interface TranslateProvider {
  name: string;

  /**
   * Load the engine once. Must be safe to call repeatedly (returns the
   * same promise). Rejects if the engine is blocked / offline.
   */
  init(options?: TranslateProviderInitOptions): Promise<void>;

  /**
   * The language the engine will apply (or has applied) on page load,
   * e.g. read from a cookie. null means "source language".
   */
  getAppliedLanguage(): string | null;

  /**
   * Translate the page into `code` (or restore the original text when
   * code === sourceLanguage). Resolves once the translation is visible.
   * Rejects if it could not be applied — the caller falls back to English.
   */
  setLanguage(code: string): Promise<void>;

  /**
   * Re-translate content that changed after the last translation
   * (called on route changes). No-op when showing the source language.
   */
  refresh(): void;

  /**
   * Forget any persisted engine state (cookies etc.). Used when the
   * engine failed to load so the next visit starts in English.
   */
  reset(): void;
}

export const translateProvider: TranslateProvider = googleTranslateProvider;
