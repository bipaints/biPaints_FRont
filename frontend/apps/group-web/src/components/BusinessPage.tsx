/**
 * BusinessPage.tsx — dedicated page for one business (/products/<slug>).
 *
 * Renders the SAME component as the Paints & Coatings page
 * (src/pages/Paints.jsx -> UnderDevelopment), so every business page has the
 * exact same hero height, typography, spacing, buttons and responsive
 * behaviour as Paints, with its own name, image, description and sections.
 *
 * Data:  src/data/businessData.ts       (route + hero image)
 * Text:  src/locales/en.ts -> skeleton.pages.<slug>
 */

import type { ComponentType } from "react";
import UnderDevelopmentJs from "./UnderDevelopment";
import { useLanguage } from "../context/LanguageContext";
import type { BusinessPageData } from "../data/businessData";

/** Props of the shared page layout (UnderDevelopment.jsx is plain JS, so we type it here). */
interface PageLayoutProps {
  pageTitle: string;
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  sections: readonly string[];
  /** Shorter hero (max half the screen) — used by all business pages */
  compactHero?: boolean;
}

const PageLayout = UnderDevelopmentJs as unknown as ComponentType<PageLayoutProps>;

interface BusinessPageProps {
  business: BusinessPageData;
}

export default function BusinessPage({ business }: BusinessPageProps) {
  const { t } = useLanguage();
  const text = t(`skeleton.pages.${business.slug}`);

  return (
    <PageLayout
      pageTitle={text.pageTitle}
      eyebrow={text.eyebrow}
      title={text.title}
      description={text.description}
      sections={text.sections}
      image={business.heroImage}
      compactHero
    />
  );
}
