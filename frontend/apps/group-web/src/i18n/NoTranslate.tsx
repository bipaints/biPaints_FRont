/**
 * NoTranslate.tsx — wrap anything that must NEVER be machine-translated:
 * brand names, product codes, prices, phone numbers, emails, addresses.
 *
 *   <NoTranslate>BI Paints</NoTranslate>
 *   <NoTranslate as="p" className="text-sm">+91 1234 567890</NoTranslate>
 *
 * Equivalent to adding translate="no" + className="notranslate" yourself:
 * `translate="no"` is the HTML standard, `notranslate` is what Google checks.
 */

import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

export type NoTranslateProps<T extends ElementType = "span"> = {
  /** Element to render (default: span) */
  as?: T;
  className?: string;
  children?: ReactNode;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "translate" | "className" | "children">;

export default function NoTranslate<T extends ElementType = "span">({
  as,
  className = "",
  children,
  ...rest
}: NoTranslateProps<T>) {
  const Tag: ElementType = as ?? "span";
  return (
    <Tag translate="no" className={`notranslate ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}

/** Spread onto any element: <h3 {...noTranslate}>BI Electronics</h3> */
export const noTranslate = { translate: "no", className: "notranslate" } as const;
