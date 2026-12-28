/**
 * seo.ts — title, description, canonical URL and share image for every route.
 *
 * Used by <Seo /> (src/components/Seo.tsx), which App.tsx renders once.
 * Text comes from src/locales/en.ts, mostly the same strings the pages show.
 *
 * Add a new public page:
 *   1. add a case below
 *   2. add its URL to public/sitemap.xml
 */

import { t } from "../context/LanguageContext";
import { BUSINESS_PAGES } from "../data/businessData";

/** Final public address of the website (no trailing slash). */
export const SITE_URL = "https://bigroups.in";

/** Share image used when a page has no own hero image. */
export const DEFAULT_OG_IMAGE = "/hero-slide-paints.jpg";

export interface SeoData {
  title: string;
  description: string;
  /** Canonical path, e.g. "/about". Omitted for pages that must not be indexed. */
  path?: string;
  /** Share image path from /public, e.g. "/about-hero-2.jpg" */
  image?: string;
  /** true = ask search engines not to index this page */
  noindex?: boolean;
}

export function getRouteSeo(route: string): SeoData {
  const business = BUSINESS_PAGES.find((b) => b.route === route);
  if (business) {
    const text = t(`skeleton.pages.${business.slug}`);
    return { title: text.pageTitle, description: text.description, path: business.route, image: business.heroImage };
  }

  switch (route) {
    case "/":
      return { title: t("meta.siteTitle"), description: t("seo.homeDescription"), path: "/" };
    case "/about":
      return { title: t("about.pageTitle"), description: t("about.company.lead"), path: "/about", image: "/about-hero-2.jpg" };
    case "/about/achievements":
      return {
        title: t("achievements.pageTitle"),
        description: t("seo.achievementsDescription"),
        path: "/about/achievements",
        image: "/about-hero-2.jpg",
      };
    case "/what-we-do":
      return { title: t("whatWeDo.pageTitle"), description: t("whatWeDo.hero.description"), path: "/what-we-do", image: "/wwd2-hero.jpg" };
    case "/where-we-are":
      return {
        title: t("whereWeAre.pageTitle"),
        description: t("whereWeAre.footprint.description"),
        path: "/where-we-are",
        image: "/wwa2-hero.jpg",
      };
    case "/sustainability":
      return {
        title: t("sustainability.pageTitle"),
        description: t("sustainability.hero.description"),
        path: "/sustainability",
        image: "/sustainability-hero-bg.jpg",
      };
    case "/bi-foundation":
      return {
        title: t("foundation.pageTitle"),
        description: t("foundation.hero.description"),
        path: "/bi-foundation",
        image: "/bi-foundation-hero.jpg",
      };
    case "/products":
    case "/businesses": // alias of /products
      return {
        title: t("businesses.pageTitle"),
        description: t("businesses.hero.description"),
        path: "/products",
        image: "/businesses/businesses-hero-daylight-office.jpg",
      };
    case "/products/paints":
      return {
        title: t("skeleton.pages.paints.studioTitle"),
        description: t("skeleton.pages.paints.studioDescription"),
        path: "/products/paints",
        image: "/journey-vision.jpg",
      };
    case "/products/paints/shop":
      return {
        title: t("skeleton.pages.paints.shopTitle"),
        description: t("skeleton.pages.paints.shopDescription"),
        path: "/products/paints/shop",
        image: "/business-protective.jpg",
      };
    case "/investors":
      return { title: t("skeleton.pages.investors.pageTitle"), description: t("skeleton.pages.investors.description"), path: "/investors" };
    case "/newsroom":
      return { title: t("skeleton.pages.newsroom.pageTitle"), description: t("skeleton.pages.newsroom.description"), path: "/newsroom" };
    case "/ecommerce":
      return { title: t("skeleton.pages.ecommerce.pageTitle"), description: t("skeleton.pages.ecommerce.description"), path: "/ecommerce", image: "/businesses/paints-feature-bi-paints-range.jpg" };
    case "/contact":
      return { title: t("contactPage.pageTitle"), description: t("contactPage.description"), path: "/contact" };
    case "/privacy":
    case "/accessibility":
    case "/cookie-policy":
    case "/human-rights":
      // Legal pages are not written yet: the page says so, and it is not indexed.
      return { title: t("meta.siteTitle"), description: t("seo.homeDescription"), noindex: true };
    case "/careers":
      return { title: t("careers.pageTitle"), description: t("careers.heroDesc"), path: "/careers", image: "/career-hero.jpg" };
    case "/admin/careers":
      // HR admin + login: private, never indexed
      return { title: "HR Admin – Careers | BI Group", description: t("seo.homeDescription"), noindex: true };
    default:
      // Shop product pages (/products/paints/<product>): indexable. The page
      // sets its own title once the product has loaded. Cart and checkout are noindex.
      if (route.startsWith("/products/paints/")) {
        const privatePage = route === "/products/paints/cart" || route === "/products/paints/checkout";
        return {
          title: t("skeleton.pages.paints.shopTitle"),
          description: t("skeleton.pages.paints.shopDescription"),
          path: route,
          image: "/business-protective.jpg",
          noindex: privatePage,
        };
      }
      // Unknown URL: the app shows its "Page not found" page. Netlify still answers
      // with status 200 (single-page app), so mark it noindex.
      return { title: t("notFound.pageTitle"), description: t("notFound.text"), noindex: true };
  }
}
