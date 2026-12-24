/**
 * brandTerms.ts — fixed translations for brand / proper names.
 *
 * Why this exists: the site is translated in the browser by Google Translate,
 * which keeps names like "BI Foundation" in English. Names listed here are
 * rendered by <BrandText> (or localizeBrandTerms for plain strings such as
 * alt text and the browser tab title) as translate="no" text in the chosen
 * language, so Google leaves them alone.
 *
 * To add a name or a language, edit this table only.
 */

export interface BrandTerm {
  /** Exact English text as written in src/locales/en.ts */
  source: string;
  /** Language code -> text to show. Languages not listed keep the English. */
  translations: Readonly<Record<string, string>>;
}

export const BRAND_TERMS: readonly BrandTerm[] = [
  {
    source: "BI Foundation",
    translations: { hi: "बीआई फाउंडेशन", gu: "બીઆઈ ફાઉન્ડેશન" },
  },
];

/** Replace every brand term in a plain string (alt text, <title>, meta tags). */
export function localizeBrandTerms(text: string, language: string): string {
  let result = text;
  for (const term of BRAND_TERMS) {
    const replacement = term.translations[language];
    if (replacement) result = result.split(term.source).join(replacement);
  }
  return result;
}

/** Split text into plain pieces and brand-term pieces (for <BrandText>). */
export interface BrandPiece {
  text: string;
  brand: boolean;
}

export function splitBrandTerms(text: string, language: string): BrandPiece[] {
  let pieces: BrandPiece[] = [{ text, brand: false }];
  for (const term of BRAND_TERMS) {
    const replacement = term.translations[language];
    if (!replacement) continue;
    pieces = pieces.flatMap((piece) => {
      if (piece.brand) return [piece];
      const parts = piece.text.split(term.source);
      const out: BrandPiece[] = [];
      parts.forEach((part, i) => {
        if (part) out.push({ text: part, brand: false });
        if (i < parts.length - 1) out.push({ text: replacement, brand: true });
      });
      return out;
    });
  }
  return pieces;
}
