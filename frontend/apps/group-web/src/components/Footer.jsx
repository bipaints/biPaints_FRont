import React, { Fragment, useState } from "react";
import { motion } from "framer-motion";
import { Mail, MapPin, Phone } from "lucide-react";
import { fadeUp, staggerContainer, viewportOnce } from "../lib/motion";
import { useLanguage } from "../context/LanguageContext";
import { submitSubscribe } from "../lib/subscribeApi";

// Link/label text lives in src/locales (footer.*), paired by index

const BUSINESS_LINKS = [
  { label: "Paints & Coatings", href: "/products/paints" },
  { label: "Modular Interiors", href: "/products" },
  { label: "Engineering Services", href: "/products" },
  { label: "Industrial Solutions", href: "/products" },
  { label: "End to End Solutions", href: "/solutions" },
];

const QUICK_LINKS = [
  { label: "About Us", href: "/about" },
  { label: "Leadership", href: "/about" },
  { label: "Sustainability", href: "/sustainability" },
  { label: "BI Foundation", href: "/bi-foundation" },
  { label: "Careers", href: "/careers" },
  { label: "News & Insights", href: "/newsroom" },
  { label: "Partners", href: "/about" },
  { label: "Contact Us", href: "/contact" },
];

const CONTACT_ITEMS = [
  { icon: MapPin, labelKey: "footer.contact.location", valueKey: "footer.contact.locationValue" },
  { icon: Mail, labelKey: "footer.contact.email", value: "info@bipaints.com", href: "mailto:info@bipaints.com" },
  { icon: Phone, labelKey: "footer.contact.phone", value: "+91 1234 567890", href: "tel:+911234567890" },
];

const BOTTOM_LINKS = [
  { label: "Accessibility Statement", href: "/accessibility", accent: false },
  { label: "Cookie Policy", href: "/cookie-policy", accent: false },
  { label: "Human Rights Request", href: "/human-rights", accent: true },
  { label: "Privacy Policy", href: "/privacy", accent: false },
];

// "website" is the hidden honeypot field (see the form below)
const EMPTY_FORM = { name: "", email: "", industry: "", message: "", consent: false, website: "" };

// Same limits as the backend (backend/app/schemas.py -> query)
const MESSAGE_MIN = 5;
const MESSAGE_MAX = 2000;

const INDUSTRIES = ["Paints & Coatings", "Wellness", "Fashion & Lifestyle", "Modular Kitchens", "Other"];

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

const SOCIALS = [
  { icon: SvgFacebook, href: "#", label: "Facebook" },
  { icon: SvgInstagram, href: "#", label: "Instagram" },
  { icon: SvgLinkedin, href: "#", label: "LinkedIn" },
];

export default function Footer() {
  const { t } = useLanguage();
  const [form, setForm] = useState(EMPTY_FORM);
  // "idle" | "sending" | "success" | "error"
  const [status, setStatus] = useState("idle");
  const [errorMessage, setErrorMessage] = useState("");
  const subscribed = status === "success";
  // Typing again hides an old success/error message (but never interrupts "sending").
  const clearStatus = () => setStatus((s) => (s === "sending" ? s : "idle"));
  const industries = t("footer.newsletter.industries");

  // Sends the contact form to the backend (POST /api/subscribe), which
  // emails it to the team. The visitor's typed message becomes the email
  // body ("query"); the chosen topic is added as the first line.
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (status === "sending") return; // ignore double clicks
    setStatus("sending");
    setErrorMessage("");

    const message = form.message.trim();
    const query = form.industry ? `Topic: ${form.industry}\n\n${message}` : message;

    const result = await submitSubscribe({
      name: form.name,
      email: form.email,
      query,
      website: form.website, // honeypot, empty for real visitors
    });

    if (result.ok) {
      setForm(EMPTY_FORM); // reset only on success
      setStatus("success");
    } else {
      setErrorMessage(result.message);
      setStatus("error");
    }
  };

  // Browser validation messages (English; browsers show these outside the page DOM)
  const invalidMessage = (key) => (e) => e.target.setCustomValidity(t(`footer.newsletter.errors.${key}`));
  const clearMessage = (e) => e.target.setCustomValidity("");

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
          style={{ paddingTop: 64, paddingBottom: 64, gap: 80 }}
        >
          <p
            className="lg:flex-1"
            style={{ fontFamily: "var(--font-pt-serif)", fontWeight: 700, fontSize: 32, lineHeight: "42px", color: "#0f1f3d" }}
          >
            {t("footer.newsletter.heading")}
          </p>

          <form onSubmit={handleSubmit} className="lg:flex-1 flex flex-col" style={{ gap: 16 }}>
            {/* Honeypot: hidden from people, but spam bots fill it in. The
                backend silently drops any submission where it has a value. */}
            <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
              <label>
                Website
                <input
                  type="text"
                  name="website"
                  tabIndex={-1}
                  autoComplete="off"
                  value={form.website}
                  onChange={(e) => setForm((f) => ({ ...f, website: e.target.value }))}
                />
              </label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3" style={{ gap: 16 }}>
              <input
                type="text"
                placeholder={t("footer.newsletter.namePlaceholder")}
                value={form.name}
                onChange={(e) => { clearMessage(e); clearStatus(); setForm((f) => ({ ...f, name: e.target.value })); }}
                onInvalid={invalidMessage("name")}
                required
                className="bg-white outline-none placeholder:text-[#999] focus:border-brand"
                style={{ padding: "14px 16px", borderRadius: 8, border: "1px solid #d1c9b8", fontSize: 14, color: "#0f1f3d" }}
              />
              <input
                type="email"
                placeholder={t("footer.newsletter.emailPlaceholder")}
                value={form.email}
                onChange={(e) => { clearMessage(e); clearStatus(); setForm((f) => ({ ...f, email: e.target.value })); }}
                onInvalid={invalidMessage("email")}
                required
                className="bg-white outline-none placeholder:text-[#999] focus:border-brand"
                style={{ padding: "14px 16px", borderRadius: 8, border: "1px solid #d1c9b8", fontSize: 14, color: "#0f1f3d" }}
              />
              <select
                value={form.industry}
                onChange={(e) => setForm((f) => ({ ...f, industry: e.target.value }))}
                className="bg-white outline-none appearance-none focus:border-brand cursor-pointer"
                style={{
                  padding: "14px 16px",
                  borderRadius: 8,
                  border: "1px solid #d1c9b8",
                  fontSize: 14,
                  color: form.industry ? "#0f1f3d" : "#999",
                }}
              >
                <option value="" disabled>
                  {t("footer.newsletter.industryPlaceholder")}
                </option>
                {INDUSTRIES.map((ind, i) => (
                  <option key={ind} value={ind}>
                    {industries[i]}
                  </option>
                ))}
              </select>
            </div>

            {/* Message box: what the visitor types here is emailed to the team */}
            <div className="flex flex-col" style={{ gap: 6 }}>
              <textarea
                name="message"
                rows={5}
                placeholder={t("footer.newsletter.messagePlaceholder")}
                value={form.message}
                onChange={(e) => { clearMessage(e); clearStatus(); setForm((f) => ({ ...f, message: e.target.value })); }}
                onInvalid={invalidMessage("message")}
                required
                minLength={MESSAGE_MIN}
                maxLength={MESSAGE_MAX}
                className="bg-white outline-none placeholder:text-[#999] focus:border-brand resize-y"
                style={{ padding: "14px 16px", borderRadius: 8, border: "1px solid #d1c9b8", fontSize: 14, color: "#0f1f3d", minHeight: 120, fontFamily: "inherit" }}
              />
              {/* Live character counter */}
              <span className="self-end" style={{ fontSize: 12, color: form.message.length >= MESSAGE_MAX ? "#b91c1c" : "#999" }}>
                {form.message.length}/{MESSAGE_MAX}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center" style={{ gap: 24 }}>
              <label className="flex items-start flex-1 cursor-pointer select-none" style={{ gap: 10 }}>
                <input
                  type="checkbox"
                  checked={form.consent}
                  onChange={(e) => { clearMessage(e); setForm((f) => ({ ...f, consent: e.target.checked })); }}
                  onInvalid={invalidMessage("consent")}
                  required
                  className="mt-0.5 shrink-0 accent-brand cursor-pointer"
                  style={{ width: 16, height: 16, borderRadius: 3 }}
                />
                <span style={{ fontSize: 13, color: "#555" }}>
                  {t("footer.newsletter.consentText").split("{link}").map((part, i) => (
                    <Fragment key={i}>
                      {i > 0 && (
                        <a href="/privacy" className="underline hover:text-brand" style={{ transition: "color 0.2s ease-in-out" }}>
                          {t("footer.newsletter.consentLink")}
                        </a>
                      )}
                      {part}
                    </Fragment>
                  ))}
                </span>
              </label>

              <button
                type="submit"
                disabled={status === "sending"}
                aria-busy={status === "sending"}
                className="shrink-0 hover:bg-brand-dark cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                style={{ padding: "14px 32px", borderRadius: 8, fontSize: 15, fontWeight: 600, color: "#fff", background: "#1a5276" }}
              >
                {status === "sending" ? t("footer.newsletter.sending") : t("footer.newsletter.subscribe")}
              </button>
            </div>
            {subscribed && (
              <p role="status" style={{ fontSize: 13, color: "#1a5276", fontWeight: 600 }}>
                {t("footer.newsletter.success")}
              </p>
            )}
            {status === "error" && (
              <p role="alert" style={{ fontSize: 13, color: "#b91c1c", fontWeight: 600 }}>
                {errorMessage}
              </p>
            )}
          </form>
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
          style={{ paddingTop: 72, paddingBottom: 72, gap: 48 }}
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
                {SOCIALS.map(({ icon: Icon, href, label }) => (
                  <a
                    key={label}
                    href={href}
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
                  {t("footer.quickLinks")[i]}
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
                      <Icon size={14} className="text-white" />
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
          <p style={{ fontSize: 13, color: "#777" }}>{t("footer.copyright")}</p>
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
