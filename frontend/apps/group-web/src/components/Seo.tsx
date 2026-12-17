/**
 * Seo.tsx — writes the <head> tags for the current page:
 * <title>, meta description, robots, canonical, Open Graph and Twitter tags.
 *
 *   <Seo title="..." description="..." path="/about" image="/about-hero-2.jpg" />
 *   <Seo title="..." description="..." noindex />
 *
 * It updates the tags already in index.html (the homepage defaults) instead of
 * adding duplicates, so link previews and Google both see one set of tags.
 * Renders nothing. App.tsx renders it once with data from src/lib/seo.ts.
 */

import { useEffect } from "react";
import { DEFAULT_OG_IMAGE, SITE_URL } from "../lib/seo";
import type { SeoData } from "../lib/seo";

/** Create or update <meta {attr}="{key}" content="...">. */
function setMeta(attr: "name" | "property", key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

/** Create, update or (href = null) remove <link rel="canonical">. */
function setCanonical(href: string | null) {
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    el?.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.rel = "canonical";
    document.head.appendChild(el);
  }
  el.href = href;
}

export default function Seo({ title, description, path, image, noindex = false }: SeoData) {
  useEffect(() => {
    const url = path ? `${SITE_URL}${path}` : null;
    const imageUrl = `${SITE_URL}${image ?? DEFAULT_OG_IMAGE}`;

    document.title = title;
    setMeta("name", "description", description);
    setMeta("name", "robots", noindex ? "noindex, nofollow" : "index, follow, max-image-preview:large");
    setCanonical(noindex ? null : url);

    setMeta("property", "og:title", title);
    setMeta("property", "og:description", description);
    setMeta("property", "og:url", url ?? SITE_URL);
    setMeta("property", "og:image", imageUrl);
    setMeta("name", "twitter:title", title);
    setMeta("name", "twitter:description", description);
    setMeta("name", "twitter:image", imageUrl);
  }, [title, description, path, image, noindex]);

  return null;
}
