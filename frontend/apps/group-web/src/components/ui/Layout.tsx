/**
 * Layout.tsx — shared page building blocks. Sizes come from the tokens in
 * src/index.css (taken from the Home page), so no page needs its own numbers.
 *
 *   <Section tone="soft">
 *     <PageContainer>
 *       <Eyebrow>Our Portfolio</Eyebrow>
 *       <Heading>Explore Our Business Verticals</Heading>
 *     </PageContainer>
 *   </Section>
 */

import type { ComponentPropsWithoutRef, ElementType, ReactNode } from "react";

const join = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join(" ");

/** Side padding that matches Home (24 / 40 / 140px). */
export function PageContainer({ className, ...rest }: ComponentPropsWithoutRef<"div">) {
  return <div className={join("ui-container", className)} {...rest} />;
}

/** Vertical rhythm that matches Home (80px top and bottom). */
export function Section({ className, ...rest }: ComponentPropsWithoutRef<"section">) {
  return <section className={join("ui-section", className)} {...rest} />;
}

type HeadingProps = { as?: "h1" | "h2" | "h3"; className?: string; children?: ReactNode } & Omit<
  ComponentPropsWithoutRef<"h2">,
  "className" | "children"
>;

/** Heading using the Home sizes: h1 = hero title, h2 = section title, h3 = card title. */
export function Heading({ as = "h2", className, children, style, ...rest }: HeadingProps) {
  const Tag: ElementType = as;
  const size = as === "h1" ? "ui-h1" : as === "h3" ? "ui-h3" : "ui-h2";
  return (
    <Tag className={join(size, className)} style={{ fontWeight: 700, ...style }} {...rest}>
      {children}
    </Tag>
  );
}

export function Eyebrow({ className, ...rest }: ComponentPropsWithoutRef<"p">) {
  return <p className={join("ui-eyebrow font-inter uppercase", className)} style={{ fontWeight: 700 }} {...rest} />;
}
