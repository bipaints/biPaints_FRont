import React from "react";
import { motion } from "framer-motion";
import { Mail, MapPin, Phone } from "lucide-react";
import { fadeUp, staggerContainer, viewportOnce } from "../lib/motion";
import { useLanguage } from "../context/LanguageContext";
import ContactForm from "./ContactForm";
import BrandText from "../i18n/BrandText";
import { BUSINESS_ROUTES } from "../data/businessData";

// Link/label text lives in src/locales (footer.*), paired by index

// The six BI businesses (labels: footer.businessLinks, same order)
const BUSINESS_LINKS = [
  { label: "BI Paints", href: BUSINESS_ROUTES.paints },
  { label: "BI Modular / Interiors", href: BUSINESS_ROUTES.modular },
  { label: "BI Electronics", href: BUSINESS_ROUTES.electronics },
  { label: "BI Agriculture", href: BUSINESS_ROUTES.agriculture },
  { label: "BI Homeopathic", href: BUSINESS_ROUTES.homeopathy },
  { label: "BI Engineering", href: BUSINESS_ROUTES.engineering },
];

const QUICK_LINKS = [
  { label: "About Us", href: "/about" },
  // "Our Leadership" section is on the Achievements page
  { label: "Leadership", href: "/about/achievements" },
  { label: "Sustainability", href: "/sustainability" },
  { label: "BI Foundation", href: "/bi-foundation" },
  { label: "Careers", href: "/careers" },
  { label: "News & Insights", href: "/newsroom" },
  // "Trusted Partners" section on the home page
  { label: "Partners", href: "#partners" },
  // The Contact page (phone, e-mail, address). The message form stays in this footer (id="contact").
  { label: "Contact Us", href: "/contact" },
];

const CONTACT_ITEMS = [
  { icon: MapPin, labelKey: "footer.contact.location", valueKey: "footer.contact.locationValue" },
  { icon: Mail, labelKey: "footer.contact.email", value: "info@bipaints.com", href: "mailto:info@bipaints.com" },
  { icon: Phone, labelKey: "footer.contact.phone", value: "+91 72111 68101", href: "tel:+917211168101" },
];

// TODO: these 4 pages do not exist yet (the URLs show the home page). Write
// the policy texts, add the pages, then add them to public/sitemap.xml.
const BOTTOM_LINKS = [
  { label: "Accessibility Statement", href: "/accessibility", accent: false },
  { label: "Cookie Policy", href: "/cookie-policy", accent: false },
  { label: "Human Rights Request", href: "/human-rights", accent: true },
  { label: "Privacy Policy", href: "/privacy", accent: false },
];

const SvgFacebook = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
  </svg>
);
const SvgInstagram = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2">
    <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
    <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
    <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
  </svg>
);
const SvgLinkedin = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor">
    <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4V9h4v1.5A6 6 0 0 1 16 8zM2 9h4v12H2zm2-7a2 2 0 1 1 0 4 2 2 0 0 1 0-4z" />
  </svg>
);

// Profile URLs taken from bipaints.com (also listed as "sameAs" in index.html).
// TODO: Instagram has no real profile URL yet. Put it in href below; until then
// (href "#") the icon is hidden instead of linking nowhere.
const SOCIALS = [
  { icon: SvgFacebook, href: "https://www.facebook.com/people/Bipaints/100095236702714/", label: "Facebook" },
  { icon: SvgInstagram, href: "#", label: "Instagram" },
  { icon: SvgLinkedin, href: "https://www.linkedin.com/company/97919930/", label: "LinkedIn" },
];

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer id="contact" className="bg-white">
      {/* section.newsletter (2276:549): px-312 py-64, gap-80 */}
      <div style={{ borderTop: "1px solid #f4f7fb", background: "#f4f7fb" }}>
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={fadeUp}
          className="flex flex-col lg:flex-row lg:items-center px-6 sm:px-10 lg:px-35"
          style={{ paddingTop: 40, paddingBottom: 40, gap: 48 }}
        >
          <p
            className="lg:flex-1"
            style={{ fontFamily: "var(--font-pt-serif)", fontWeight: 700, fontSize: 32, lineHeight: "42px", color: "#0f1f3d" }}
          >
            {t("footer.newsletter.heading")}
          </p>

          {/* Contact form (name, email, phone, city, topic, position for Career, message) */}
          <ContactForm className="lg:flex-1" />
        </motion.div>
      </div>

      {/* section.footer-main (2276:567): px-312 py-72, gap-80 */}
      <div style={{ borderTop: "1px solid #e8e0ce" }}>
        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={staggerContainer(0.1)}
          className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 px-6 sm:px-10 lg:px-35"
          style={{ paddingTop: 'var(--section-y)', paddingBottom: 'var(--section-y)', gap: 'var(--grid-gap)' }}
        >
          <motion.div variants={fadeUp} className="flex flex-col" style={{ gap: 20 }}>
            <a href="/" className="inline-block w-fit">
              <img src="/bi-logo.svg" translate="no" alt={t("common.biGroup")} style={{ height: 40, width: "auto" }} />
            </a>
            <p style={{ fontSize: 13, lineHeight: "20.8px", color: "#6b7280" }}>
              {t("footer.about")}
            </p>
            <div className="flex flex-col" style={{ gap: 12 }}>
              <p style={{ fontWeight: 600, fontSize: 13, color: "#0f1f3d" }}>{t("footer.followUs")}</p>
              <div className="flex items-center" style={{ gap: 12 }}>
                {SOCIALS.filter((s) => s.href !== "#").map(({ icon: Icon, href, label }) => (
                  <a
                    key={label}
                    href={href}
                    {...(href.startsWith("http") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    aria-label={t(`footer.social.${label.toLowerCase()}`)}
                    className="flex items-center justify-center text-white hover:bg-brand cursor-pointer"
                    style={{ width: 36, height: 36, borderRadius: 18, background: "#0f1f3d", transition: "background-color 0.2s ease-in-out" }}
                  >
                    <Icon />
                  </a>
                ))}
              </div>
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="flex flex-col" style={{ gap: 20 }}>
            <div className="flex flex-col" style={{ gap: 8 }}>
              <h3 style={{ fontWeight: 700, fontSize: 18, color: "#0f1f3d", fontFamily: "var(--font-serif)" }}>{t("footer.businessesHeading")}</h3>
              <span style={{ width: 40, height: 3, borderRadius: 2, background: "#c8963e" }} />
            </div>
            <div className="flex flex-col" style={{ gap: 10 }}>
              {BUSINESS_LINKS.map((link, i) => (
                <a key={link.label} href={link.href} className="hover:text-brand-dark cursor-pointer" style={{ fontSize: 14, color: "#6b7280", transition: "color 0.2s ease-in-out" }}>
                  {t("footer.businessLinks")[i]}
                </a>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="flex flex-col" style={{ gap: 20 }}>
            <div className="flex flex-col" style={{ gap: 8 }}>
              <h3 style={{ fontWeight: 700, fontSize: 18, color: "#0f1f3d", fontFamily: "var(--font-serif)" }}>{t("footer.quickLinksHeading")}</h3>
              <span style={{ width: 40, height: 3, borderRadius: 2, background: "#c8963e" }} />
            </div>
            <div className="flex flex-col" style={{ gap: 10 }}>
              {QUICK_LINKS.map((link, i) => (
                <a key={link.label} href={link.href} className="hover:text-brand-dark cursor-pointer" style={{ fontSize: 14, color: "#6b7280", transition: "color 0.2s ease-in-out" }}>
                  <BrandText>{t("footer.quickLinks")[i]}</BrandText>
                </a>
              ))}
            </div>
          </motion.div>

          <motion.div variants={fadeUp} className="flex flex-col" style={{ gap: 20 }}>
            <div className="flex flex-col" style={{ gap: 8 }}>
              <h3 style={{ fontWeight: 700, fontSize: 18, color: "#0f1f3d", fontFamily: "var(--font-serif)" }}>{t("footer.contactHeading")}</h3>
              <span style={{ width: 40, height: 3, borderRadius: 2, background: "#c8963e" }} />
            </div>
            <div className="flex flex-col" style={{ gap: 16 }}>
              {CONTACT_ITEMS.map(({ icon: Icon, labelKey, valueKey, value: rawValue, href }) => {
                const label = t(labelKey);
                const value = valueKey ? t(valueKey) : rawValue;
                const row = (
                  <div className="flex items-start" style={{ gap: 12 }}>
                    <span
                      className="flex items-center justify-center shrink-0"
                      style={{ width: 28, height: 28, borderRadius: 14, background: "#c8963e" }}
                    >
                      <Icon size={14} className="text-[#0f1f3d]" />
                    </span>
                    <div className="flex flex-col" style={{ gap: 2 }}>
                      <p style={{ fontWeight: 700, fontSize: 13, color: "#0f1f3d" }}>{label}</p>
                      {/* Email, phone and address are never machine-translated */}
                      <p className="notranslate" translate="no" style={{ fontSize: 12, lineHeight: 1.5, color: "#6b7280" }}>{value}</p>
                    </div>
                  </div>
                );
                return href ? (
                  <a key={labelKey} href={href} className="hover:opacity-80 cursor-pointer">
                    {row}
                  </a>
                ) : (
                  <div key={labelKey}>{row}</div>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      </div>

      {/* section.copyright (2276:629): bg #f5f3ee, px-312 py-20, text 13px */}
      <div style={{ borderTop: "1px solid #f4f7fb", background: "#f4f7fb" }}>
        <div className="flex flex-col sm:flex-row items-center justify-between px-6 sm:px-10 lg:px-35" style={{ paddingTop: 20, paddingBottom: 20, gap: 12 }}>
          <p style={{ fontSize: 13, color: "#5f6672" }}>{t("footer.copyright")}</p>
          <div className="flex flex-wrap items-center justify-center" style={{ columnGap: 32, rowGap: 4 }}>
            {BOTTOM_LINKS.map((item, i) => (
              <a key={item.label} href={item.href} className="hover:text-brand cursor-pointer" style={{ fontSize: 13, color: item.accent ? "#1a5276" : "#555", transition: "color 0.2s ease-in-out" }}>
                {t("footer.bottomLinks")[i]}
              </a>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
