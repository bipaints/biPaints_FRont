/**
 * languages.ts — the ONE place to add or remove website languages.
 *
 * code        Google Translate language code (also used for <html lang>)
 * label       Name shown in the switcher, in its own script
 * short       Compact label for the desktop header button
 * englishName Used for accessible labels / tooltips
 * dir         "rtl" for right-to-left scripts (Urdu, Arabic, ...)
 *
 * The first entry must be the language the site is written in (SOURCE_LANGUAGE).
 * To add a language, append an entry with a code Google Translate supports:
 * https://cloud.google.com/translate/docs/languages
 */

export type TextDirection = "ltr" | "rtl";

export interface Language {
  code: string;
  label: string;
  short: string;
  englishName: string;
  dir: TextDirection;
}

export const SOURCE_LANGUAGE = "en";

export const LANGUAGES: readonly Language[] = [
  { code: "en", label: "English", short: "Eng", englishName: "English", dir: "ltr" },
  { code: "hi", label: "हिंदी", short: "हिंदी", englishName: "Hindi", dir: "ltr" },
  { code: "gu", label: "ગુજરાતી", short: "ગુજરાતી", englishName: "Gujarati", dir: "ltr" },
];

export const getLanguage = (code: string | null | undefined): Language | undefined =>
  LANGUAGES.find((l) => l.code === code);

/** Type guard: narrows `string | null` to `string` when the code is supported. */
export const isSupportedLanguage = (code: string | null | undefined): code is string => Boolean(getLanguage(code));

/** Codes the translation engine should offer (everything except the source). */
export const TARGET_LANGUAGE_CODES: string[] = LANGUAGES.map((l) => l.code).filter((c) => c !== SOURCE_LANGUAGE);
