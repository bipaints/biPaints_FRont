/**
 * businessData.ts — one place for every business: its route and its images.
 *
 * Text (title, description, sections) lives in src/locales/en.ts under
 * skeleton.pages.<slug>, like every other page on the site, so it is
 * translated by the in-browser translator.
 *
 * Add a new business:
 *   1. add its slug to BusinessSlug and an entry to BUSINESS_PAGES below
 *   2. add skeleton.pages.<slug> text to src/locales/en.ts
 * The route is registered in App.tsx automatically.
 *
 * Paints & Coatings keeps its own page (src/pages/Paints.jsx); it is listed in
 * BUSINESS_ROUTES only so every link to it comes from the same place.
 */

/** Businesses that use the shared BusinessPage component. */
export type BusinessSlug = "modular" | "electronics" | "agriculture" | "homeopathy" | "engineering";

/** Every business that has a dedicated page (including Paints). */
export type AnyBusinessSlug = BusinessSlug | "paints";

export interface BusinessPageData {
  slug: BusinessSlug;
  /** URL of the dedicated page, e.g. "/products/modular" */
  route: `/products/${string}`;
  /** Hero background image (from /public) */
  heroImage: string;
}

/** Route of each business page. Use this for every link to a business. */
export const BUSINESS_ROUTES: Readonly<Record<AnyBusinessSlug, `/products/${string}`>> = {
  paints: "/products/paints",
  modular: "/products/modular",
  electronics: "/products/electronics",
  agriculture: "/products/agriculture",
  homeopathy: "/products/homeopathy",
  engineering: "/products/engineering",
};

export const BUSINESS_PAGES: readonly BusinessPageData[] = [
  {
    slug: "modular",
    route: BUSINESS_ROUTES.modular,
    heroImage: "/businesses/modular-feature-bright-living-room.jpg",
  },
  {
    slug: "electronics",
    route: BUSINESS_ROUTES.electronics,
    heroImage: "/businesses/electronics-feature-pcb-assembly.jpg",
  },
  {
    slug: "agriculture",
    route: BUSINESS_ROUTES.agriculture,
    heroImage: "/businesses/agriculture-feature-paddy-farm.jpg",
  },
  {
    slug: "homeopathy",
    route: BUSINESS_ROUTES.homeopathy,
    heroImage: "/businesses/homeopathic-feature-remedy-kit.jpg",
  },
  {
    slug: "engineering",
    route: BUSINESS_ROUTES.engineering,
    heroImage: "/businesses/engineering-feature-automation-lab.jpg",
  },
];
