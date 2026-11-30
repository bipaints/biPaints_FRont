/**
 * LanguageContext.jsx — text lookup + language state for components.
 *
 *   const { t, language, setLanguage } = useLanguage();
 *   <h1>{t("home.impact.heading")}</h1>
 *
 * - Website text is written ONCE, in English, in src/locales/en.js.
 *   There are no per-language files: the rendered page is translated in the
 *   browser by the engine behind src/i18n/translateProvider.js.
 * - New pages don't even need t(): plain English JSX is translated too.
 * - Keys are dot paths; a key may resolve to a string, array or object.
 * - {name} placeholders are filled from `vars`: t("common.goToSlide", { n: 2 }).
 */

import { useGoogleTranslate } from "../i18n/useGoogleTranslate";
import en from "../locales/en";

const resolveKey = (key) =>
  key.split(".").reduce((node, part) => (node == null ? undefined : node[part]), en);

export function t(key, vars) {
  const value = resolveKey(key);
  if (value === undefined) {
    if (import.meta.env.DEV) console.warn(`[i18n] Missing text key: ${key}`);
    return key;
  }
  if (typeof value === "string" && vars) {
    return value.replace(/\{(\w+)\}/g, (match, name) => (vars[name] ?? match));
  }
  return value;
}

export function useLanguage() {
  const { language, setLanguage } = useGoogleTranslate();
  return { language, setLanguage, t };
}
