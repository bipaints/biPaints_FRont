/**
 * Globals created by the Google Translate Website Element script
 * (https://translate.google.com/translate_a/element.js). Only the parts the
 * site uses are declared — see src/i18n/providers/googleTranslateProvider.ts.
 */

interface GoogleTranslateElementOptions {
  pageLanguage: string;
  /** Comma-separated language codes, e.g. "hi,gu" */
  includedLanguages?: string;
  autoDisplay?: boolean;
}

interface GoogleTranslateElementConstructor {
  new (options: GoogleTranslateElementOptions, elementId: string): unknown;
}

interface Window {
  google?: {
    translate?: {
      TranslateElement?: GoogleTranslateElementConstructor;
    };
  };
  /** Callback name passed to element.js via ?cb= */
  googleTranslateElementInit?: () => void;
}
