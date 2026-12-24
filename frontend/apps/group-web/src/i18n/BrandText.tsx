/**
 * BrandText.tsx — render a string with its brand names in the active language.
 *
 *   <BrandText>{t("nav.items.foundation")}</BrandText>
 *   <p><BrandText>{t("foundation.hero.description")}</BrandText></p>
 *
 * Names from brandTerms.ts are shown as "बीआई फाउंडेशन" (etc.) inside a
 * translate="no" span so Google Translate cannot change them back. Everything
 * else in the string is left for Google to translate. In English (or for a
 * string without brand names) it renders the plain text.
 */

import { Fragment } from "react";
import { useGoogleTranslate } from "./useGoogleTranslate";
import { splitBrandTerms } from "./brandTerms";

export default function BrandText({ children }: { children: string }) {
  const { language } = useGoogleTranslate();
  const pieces = splitBrandTerms(children, language);
  if (pieces.length === 1 && !pieces[0]?.brand) return <>{children}</>;
  return (
    <>
      {pieces.map((piece, i) =>
        piece.brand ? (
          <span key={i} translate="no" className="notranslate">
            {piece.text}
          </span>
        ) : (
          <Fragment key={i}>{piece.text}</Fragment>
        )
      )}
    </>
  );
}
