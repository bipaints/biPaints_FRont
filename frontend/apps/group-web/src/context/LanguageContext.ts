/**
 * LanguageContext.ts — text lookup + language state for components.
 *
 *   const { t, language, setLanguage } = useLanguage();
 *   <h1>{t("home.impact.heading")}</h1>
 *
 * - Website text is written ONCE, in English, in src/locales/en.ts.
 *   There are no per-language files: the rendered page is translated in the
 *   browser by the engine behind src/i18n/translateProvider.ts.
 * - New pages don't even need t(): plain English JSX is translated too.
 * - Keys are dot paths; a key may resolve to a string, array or object.
 * - {name} placeholders are filled from `vars`: t("common.goToSlide", { n: 2 }).
 *
 * Type safety: in .ts/.tsx files the key is checked against en.ts, so a typo
 * is a compile error and the return type matches the value at that key
 * (string, string[], object, ...). Existing .jsx files are unaffected.
 */

import { useGoogleTranslate } from "../i18n/useGoogleTranslate";
import en from "../locales/en";
import type { Messages } from "../locales/en";

/** Every dot path into en.ts, e.g. "meta.siteTitle" | "nav.items" | "nav.items.about". Arrays are leaves. */
type DotPath<T> = T extends readonly unknown[]
  ? never
  : T extends object
    ? { [K in keyof T & string]: K | (DotPath<T[K]> extends never ? never : `${K}.${DotPath<T[K]>}`) }[keyof T & string]
    : never;

/** Value found at a dot path. */
type ValueAt<T, P extends string> = P extends `${infer Head}.${infer Rest}`
  ? Head extends keyof T
    ? ValueAt<T[Head], Rest>
    : never
  : P extends keyof T
    ? T[P]
    : never;

export type TranslationKey = DotPath<Messages>;
export type TranslationValue<K extends TranslationKey> = ValueAt<Messages, K>;
/** Values for {name} placeholders */
export type TranslationVars = Record<string, string | number>;

const resolveKey = (key: string): unknown =>
  key
    .split(".")
    .reduce<unknown>(
      (node, part) => (node == null ? undefined : (node as Record<string, unknown>)[part]),
      en
    );

export function t<K extends TranslationKey>(key: K, vars?: TranslationVars): TranslationValue<K> {
  const value = resolveKey(key);
  if (value === undefined) {
    if (import.meta.env.DEV) console.warn(`[i18n] Missing text key: ${key}`);
    // Runtime fallback for keys built dynamically in .jsx files
    return key as unknown as TranslationValue<K>;
  }
  if (typeof value === "string" && vars) {
    return value.replace(/\{(\w+)\}/g, (match, name: string) =>
      String(vars[name] ?? match)
    ) as TranslationValue<K>;
  }
  return value as TranslationValue<K>;
}

export function useLanguage() {
  const { language, setLanguage } = useGoogleTranslate();
  return { language, setLanguage, t };
}
