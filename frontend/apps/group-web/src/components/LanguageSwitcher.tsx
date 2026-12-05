/**
 * LanguageSwitcher.tsx — the site's own language buttons (Google's dropdown stays hidden).
 *
 *   <LanguageSwitcher variant="dropdown" />   desktop header
 *   <LanguageSwitcher variant="pills" />      mobile menu
 *
 * Languages come from src/i18n/languages.ts. The whole switcher is marked
 * translate="no" so the language names are never translated themselves.
 */

import { useState } from "react";
import type { CSSProperties } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronDown, Check, Loader2 } from "lucide-react";
import { EASE_OUT } from "../lib/motion";
import { useGoogleTranslate } from "../i18n/useGoogleTranslate";

const NAV_TEXT_STYLE: CSSProperties = { fontSize: 14, fontWeight: 700, lineHeight: "20px" };

export interface LanguageSwitcherProps {
  /** "dropdown" for the desktop header, "pills" for the mobile menu */
  variant?: "dropdown" | "pills";
  /** Called after a language is chosen (e.g. to close the mobile menu) */
  onSelect?: (code: string) => void;
}

export default function LanguageSwitcher({ variant = "dropdown", onSelect }: LanguageSwitcherProps) {
  const { language, pendingLanguage, isTranslating, isAvailable, languages, setLanguage } = useGoogleTranslate();
  const [open, setOpen] = useState(false);

  const shown = pendingLanguage || language;
  const sourceLanguage = languages[0];
  if (!sourceLanguage) throw new Error("LANGUAGES in src/i18n/languages.ts must not be empty");
  const current = languages.find((l) => l.code === shown) ?? sourceLanguage;
  const unavailableTitle = "Translation is currently unavailable";

  const choose = (code: string) => {
    setLanguage(code);
    setOpen(false);
    onSelect?.(code);
  };

  const isDisabled = (code: string) => !isAvailable && code !== sourceLanguage.code;

  if (variant === "pills") {
    return (
      <div
        className="notranslate flex flex-wrap items-center gap-2"
        translate="no"
        role="group"
        aria-label="Language"
        aria-busy={isTranslating}
      >
        {languages.map((l) => {
          const active = shown === l.code;
          return (
            <button
              key={l.code}
              type="button"
              lang={l.code}
              dir={l.dir}
              aria-pressed={active}
              aria-label={l.englishName}
              disabled={isDisabled(l.code)}
              title={isDisabled(l.code) ? unavailableTitle : l.englishName}
              onClick={() => choose(l.code)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-semibold cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
              style={{
                background: active ? "var(--color-brand)" : "var(--color-cream)",
                color: active ? "#fff" : "var(--color-ink-dark)",
                transition: "all 0.2s ease-in-out",
              }}
            >
              {active && isTranslating && <Loader2 size={12} className="animate-spin" aria-hidden="true" />}
              {l.label}
            </button>
          );
        })}
      </div>
    );
  }

  return (
    <div
      className="notranslate relative"
      translate="no"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        className="flex items-center gap-1 uppercase whitespace-nowrap text-black hover:text-brand"
        style={NAV_TEXT_STYLE}
        aria-label={`Language: ${current.englishName}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-busy={isTranslating}
        onClick={() => setOpen((o) => !o)}
      >
        {isTranslating && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
        <span lang={current.code} dir={current.dir}>{current.short}</span>
        <ChevronDown size={13} className={`transition-transform duration-300 ${open ? "rotate-180" : ""}`} />
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.35, ease: EASE_OUT }}
            className="absolute top-full right-0 mt-4 w-40 rounded-2xl bg-white p-2 border border-black/5"
            role="listbox"
            aria-label="Language"
            style={{ boxShadow: "0 24px 48px -12px rgba(15,31,61,0.2)" }}
          >
            {languages.map((l) => {
              const active = shown === l.code;
              return (
                <button
                  key={l.code}
                  type="button"
                  role="option"
                  aria-selected={active}
                  lang={l.code}
                  dir={l.dir}
                  disabled={isDisabled(l.code)}
                  title={isDisabled(l.code) ? unavailableTitle : l.englishName}
                  onClick={() => choose(l.code)}
                  className={`flex items-center justify-between w-full text-start px-4 py-2.5 rounded-xl text-small font-medium hover:bg-brand/5 hover:text-brand cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-transparent ${
                    active ? "text-brand bg-brand/5" : "text-ink-dark/85"
                  }`}
                  style={{ transition: "all 0.15s ease-out" }}
                >
                  {l.label}
                  {active &&
                    (isTranslating ? (
                      <Loader2 size={14} className="animate-spin" aria-hidden="true" />
                    ) : (
                      <Check size={14} aria-hidden="true" />
                    ))}
                </button>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
