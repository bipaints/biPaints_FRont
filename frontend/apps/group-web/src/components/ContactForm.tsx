/**
 * ContactForm.tsx — the website Contact form (shown in the footer).
 *
 * Fields: name, email, phone, city, topic (enquiry type), position (only for
 * "Career"), message, consent, plus a hidden honeypot for spam bots.
 *
 * - Validates in the browser first and shows an inline error under each field
 *   (the backend validates again — never trust the browser alone).
 * - "Position Applying For" slides in only when the topic is "Career"; it is
 *   cleared (and not sent) when the visitor picks another topic.
 * - Sends to POST /api/subscribe via src/lib/subscribeApi.ts.
 */

import { Fragment, useEffect, useState, type ChangeEvent, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLanguage } from "../context/LanguageContext";
import {
  CAREER,
  ENQUIRY_TYPES,
  isEnquiryType,
  submitSubscribe,
  warmUpApi,
  type EnquiryType,
  type FieldError,
  type SubscribePayload,
} from "../lib/subscribeApi";
import { PREFILL_EVENT, type ContactPrefill } from "../lib/contactPrefill";

// ---- Types -----------------------------------------------------------------

/** Everything the visitor types (form state). */
interface ContactFormData {
  name: string;
  email: string;
  phone: string;
  city: string;
  /** "" = nothing chosen yet */
  enquiryType: EnquiryType | "";
  /** Only used when enquiryType is "Career" */
  position?: string;
  message: string;
  consent: boolean;
  /** Honeypot — hidden from people, bots fill it in */
  website: string;
}

/** Fields that can show an inline error. */
type FieldName = "name" | "email" | "phone" | "city" | "enquiryType" | "position" | "message" | "consent";
type FieldErrors = Partial<Record<FieldName, string>>;
type Status = "idle" | "sending" | "success" | "error";

// ---- Rules (same as backend/app/schemas.py) ----------------------------------

const EMPTY_FORM: ContactFormData = {
  name: "",
  email: "",
  phone: "",
  city: "",
  enquiryType: "",
  message: "",
  consent: false,
  website: "",
};

const NAME_MIN = 2;
const NAME_MAX = 100;
const MESSAGE_MIN = 5;
const MESSAGE_MAX = 2000;
const POSITION_MAX = 100;
const CITY_MAX = 50;

/** Optional +91, then 10 digits starting with 6-9 (after removing spaces/dashes). */
const PHONE_RE = /^(?:\+91)?([6-9]\d{9})$/;
/** 2-50 characters, letters and spaces only. */
const CITY_RE = /^[A-Za-z ]{2,50}$/;
/** Simple email shape check; the backend does the strict check. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** "+91 98765-43210" -> "+919876543210"; null if it is not a valid Indian mobile. */
function normalizePhone(raw: string): string | null {
  const match = PHONE_RE.exec(raw.replace(/[\s-]/g, ""));
  return match ? `+91${match[1]}` : null;
}

/** "  New   Delhi " -> "New Delhi" */
function collapseSpaces(value: string): string {
  return value.trim().replace(/\s+/g, " ");
}

/** Backend field name -> form field name (for showing 422 errors inline). */
const SERVER_FIELD_MAP: Record<string, FieldName> = {
  name: "name",
  email: "email",
  phone: "phone",
  city: "city",
  enquiry_type: "enquiryType",
  position: "position",
  query: "message",
};

// ---- Styling (same look as the rest of the footer) ---------------------------

const BORDER = "#d1c9b8";
const ERROR_RED = "#b91c1c";

function inputStyle(hasError: boolean, extra?: CSSProperties): CSSProperties {
  return {
    padding: "10px 14px",
    borderRadius: 8,
    border: `1px solid ${hasError ? ERROR_RED : BORDER}`,
    fontSize: 14,
    color: "#0f1f3d",
    width: "100%",
    ...extra,
  };
}

const INPUT_CLASS = "bg-white outline-none placeholder:text-[#6b7280] focus:border-brand";

/** A field wrapper: hidden label (for screen readers) + input + inline error. */
function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col min-w-0" style={{ gap: 4 }}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      {children}
      {error && (
        <span id={`${id}-error`} role="alert" style={{ fontSize: 12, color: ERROR_RED }}>
          {error}
        </span>
      )}
    </div>
  );
}

// ---- Component ---------------------------------------------------------------

export default function ContactForm({ className = "" }: { className?: string }) {
  const { t } = useLanguage();
  const [form, setForm] = useState<ContactFormData>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [status, setStatus] = useState<Status>("idle");
  const [serverMessage, setServerMessage] = useState("");
  // true when sending takes longer than a few seconds (server waking up)
  const [slow, setSlow] = useState(false);

  // Wake the (free, sleeping) backend as soon as the form is on the page,
  // so it is ready by the time the visitor presses "Send".
  useEffect(() => {
    warmUpApi();
  }, []);

  // Other pages can fill in the topic + message (e.g. "Request a quote" on
  // the Paints page) — see src/lib/contactPrefill.ts.
  useEffect(() => {
    const onPrefill = (e: Event) => {
      const { enquiryType, message } = (e as CustomEvent<ContactPrefill>).detail;
      setForm((f) => ({ ...f, enquiryType, position: undefined, message }));
      setErrors((errs) => ({ ...errs, enquiryType: undefined, message: undefined }));
      setStatus("idle");
    };
    window.addEventListener(PREFILL_EVENT, onPrefill);
    return () => window.removeEventListener(PREFILL_EVENT, onPrefill);
  }, []);

  const industryLabels = t("footer.newsletter.industries");
  const isCareer = form.enquiryType === CAREER;

  /** Update one field, hide its error and any old success/error message. */
  function setField<K extends keyof ContactFormData>(key: K, value: ContactFormData[K]): void {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((errs) => ({ ...errs, [key]: undefined }));
    setStatus((s) => (s === "sending" ? s : "idle"));
  }

  function handleEnquiryChange(e: ChangeEvent<HTMLSelectElement>): void {
    const value = e.target.value;
    const enquiryType: EnquiryType | "" = isEnquiryType(value) ? value : "";
    // Leaving "Career" clears the position so it is never sent by mistake.
    setForm((f) => ({ ...f, enquiryType, position: enquiryType === CAREER ? f.position : undefined }));
    setErrors((errs) => ({ ...errs, enquiryType: undefined, position: undefined }));
    setStatus((s) => (s === "sending" ? s : "idle"));
  }

  /** Browser-side checks. Returns an error per invalid field (empty object = all good). */
  function validate(data: ContactFormData): FieldErrors {
    const found: FieldErrors = {};
    const name = data.name.trim();
    const message = data.message.trim();

    if (name.length < NAME_MIN || name.length > NAME_MAX) found.name = t("footer.newsletter.errors.name");
    if (!EMAIL_RE.test(data.email.trim())) found.email = t("footer.newsletter.errors.email");
    if (!normalizePhone(data.phone)) found.phone = t("footer.newsletter.errors.phone");
    if (!CITY_RE.test(collapseSpaces(data.city))) found.city = t("footer.newsletter.errors.city");
    if (data.enquiryType === CAREER && !data.position?.trim()) found.position = t("footer.newsletter.errors.position");
    if (message.length < MESSAGE_MIN || message.length > MESSAGE_MAX) found.message = t("footer.newsletter.errors.message");
    if (!data.consent) found.consent = t("footer.newsletter.errors.consent");
    return found;
  }

  /** Turn the backend's 422 list into inline errors. */
  function mapServerErrors(list: FieldError[]): FieldErrors {
    const mapped: FieldErrors = {};
    for (const err of list) {
      const field = SERVER_FIELD_MAP[err.field];
      if (field && !mapped[field]) mapped[field] = err.message;
    }
    return mapped;
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>): Promise<void> {
    e.preventDefault();
    if (status === "sending") return; // ignore double clicks

    const found = validate(form);
    if (Object.keys(found).length > 0) {
      setErrors(found);
      setStatus("idle");
      return;
    }

    const position = form.position?.trim();
    const payload: SubscribePayload = {
      name: form.name.trim(),
      email: form.email.trim(),
      phone: normalizePhone(form.phone) ?? form.phone, // validated above, so never null here
      city: collapseSpaces(form.city),
      query: form.message.trim(),
      website: form.website, // honeypot, empty for real visitors
      ...(form.enquiryType ? { enquiry_type: form.enquiryType } : {}),
      // Position is sent ONLY for Career enquiries
      ...(isCareer && position ? { position } : {}),
    };

    setStatus("sending");
    setServerMessage("");
    // After 5 s without an answer, tell the visitor it is still working.
    const slowTimer = window.setTimeout(() => setSlow(true), 5000);
    const result = await submitSubscribe(payload);
    window.clearTimeout(slowTimer);
    setSlow(false);

    if (result.ok) {
      setForm(EMPTY_FORM); // reset only on success
      setErrors({});
      setStatus("success");
    } else {
      setErrors(mapServerErrors(result.fieldErrors));
      setServerMessage(result.message);
      setStatus("error");
    }
  }

  /** Common accessibility props for an input with a possible error. */
  const a11y = (id: string, field: FieldName) => ({
    id,
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": errors[field] ? `${id}-error` : undefined,
  });

  return (
    <form onSubmit={handleSubmit} noValidate className={`relative flex flex-col ${className}`} style={{ gap: 10 }}>
      {/* Honeypot: hidden from people, but spam bots fill it in. The
          backend silently drops any submission where it has a value.
          IMPORTANT: the name/label must NOT look like a normal field
          ("website", "url", "company"...), otherwise browser AUTOFILL fills it
          for real visitors and their messages are silently dropped.
          The value is still sent to the API as "website". */}
      <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
        <label>
          Leave this field empty
          <input
            type="text"
            name="bi_hp_field"
            tabIndex={-1}
            autoComplete="off"
            data-lpignore="true"
            data-1p-ignore="true"
            data-form-type="other"
            value={form.website}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setField("website", e.target.value)}
          />
        </label>
      </div>

      {/* Compact grid: 1 column on mobile, 2 on tablets, 3 on desktop
          Row 1: Name | Email | Phone    Row 2: City | Topic | Position (Career only) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3" style={{ gap: 10 }}>
        <Field id="cf-name" label={t("footer.newsletter.namePlaceholder")} error={errors.name}>
          <input
            {...a11y("cf-name", "name")}
            type="text"
            name="name"
            autoComplete="name"
            required
            maxLength={NAME_MAX}
            placeholder={t("footer.newsletter.namePlaceholder")}
            value={form.name}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setField("name", e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle(Boolean(errors.name))}
          />
        </Field>

        <Field id="cf-email" label={t("footer.newsletter.emailPlaceholder")} error={errors.email}>
          <input
            {...a11y("cf-email", "email")}
            type="email"
            name="email"
            autoComplete="email"
            required
            placeholder={t("footer.newsletter.emailPlaceholder")}
            value={form.email}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setField("email", e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle(Boolean(errors.email))}
          />
        </Field>

        <Field id="cf-phone" label={t("footer.newsletter.phonePlaceholder")} error={errors.phone}>
          <input
            {...a11y("cf-phone", "phone")}
            type="tel"
            name="phone"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={16}
            placeholder={t("footer.newsletter.phonePlaceholder")}
            value={form.phone}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setField("phone", e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle(Boolean(errors.phone))}
          />
        </Field>

        <Field id="cf-city" label={t("footer.newsletter.cityPlaceholder")} error={errors.city}>
          <input
            {...a11y("cf-city", "city")}
            type="text"
            name="city"
            autoComplete="address-level2"
            required
            maxLength={CITY_MAX}
            placeholder={t("footer.newsletter.cityPlaceholder")}
            value={form.city}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setField("city", e.target.value)}
            className={INPUT_CLASS}
            style={inputStyle(Boolean(errors.city))}
          />
        </Field>

        {/* Topic (enquiry type) */}
        <Field id="cf-enquiry" label={t("footer.newsletter.industryPlaceholder")} error={errors.enquiryType}>
          <select
            {...a11y("cf-enquiry", "enquiryType")}
            name="enquiry_type"
            value={form.enquiryType}
            onChange={handleEnquiryChange}
            className="bg-white outline-none appearance-none focus:border-brand cursor-pointer"
            style={inputStyle(Boolean(errors.enquiryType), { color: form.enquiryType ? "#0f1f3d" : "#6b7280" })}
          >
            <option value="" disabled>
              {t("footer.newsletter.industryPlaceholder")}
            </option>
            {ENQUIRY_TYPES.map((type, i) => (
              <option key={type} value={type}>
                {industryLabels[i] ?? type}
              </option>
            ))}
          </select>
        </Field>

        {/* Position: fades/slides in next to Topic only for Career */}
        <AnimatePresence initial={false}>
          {isCareer && (
            <motion.div
              key="position"
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              transition={{ duration: 0.22, ease: "easeOut" }}
            >
              <Field id="cf-position" label={t("footer.newsletter.positionPlaceholder")} error={errors.position}>
                <input
                  {...a11y("cf-position", "position")}
                  type="text"
                  name="position"
                  required
                  maxLength={POSITION_MAX}
                  placeholder={t("footer.newsletter.positionPlaceholder")}
                  value={form.position ?? ""}
                  onChange={(e: ChangeEvent<HTMLInputElement>) => setField("position", e.target.value)}
                  className={INPUT_CLASS}
                  style={inputStyle(Boolean(errors.position))}
                />
              </Field>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Message box: what the visitor types here is emailed to the team.
          2 rows by default; the visitor can drag it taller (resize-y). */}
      <Field id="cf-message" label={t("footer.newsletter.messagePlaceholder")} error={errors.message}>
        <div className="relative">
          <textarea
            {...a11y("cf-message", "message")}
            name="message"
            rows={2}
            required
            maxLength={MESSAGE_MAX}
            placeholder={t("footer.newsletter.messagePlaceholder")}
            value={form.message}
            onChange={(e: ChangeEvent<HTMLTextAreaElement>) => setField("message", e.target.value)}
            className={`${INPUT_CLASS} resize-y block`}
            style={inputStyle(Boolean(errors.message), { minHeight: 64, fontFamily: "inherit", paddingBottom: 22 })}
          />
          {/* Live character counter, inside the box (bottom-right) */}
          <span
            className="absolute pointer-events-none"
            style={{ right: 12, bottom: 6, fontSize: 11, color: form.message.length >= MESSAGE_MAX ? ERROR_RED : "#6b7280" }}
          >
            {form.message.length}/{MESSAGE_MAX}
          </span>
        </div>
      </Field>

      <div className="flex flex-col sm:flex-row sm:items-center" style={{ gap: 16 }}>
        <div className="flex flex-col flex-1" style={{ gap: 6 }}>
          <label className="flex items-start cursor-pointer select-none" style={{ gap: 10 }}>
            <input
              type="checkbox"
              name="consent"
              required
              aria-invalid={Boolean(errors.consent)}
              checked={form.consent}
              onChange={(e: ChangeEvent<HTMLInputElement>) => setField("consent", e.target.checked)}
              className="mt-0.5 shrink-0 accent-brand cursor-pointer"
              style={{ width: 16, height: 16, borderRadius: 3 }}
            />
            <span style={{ fontSize: 13, color: "#555" }}>
              {t("footer.newsletter.consentText")
                .split("{link}")
                .map((part, i) => (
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
          {errors.consent && (
            <span role="alert" style={{ fontSize: 12, color: ERROR_RED }}>
              {errors.consent}
            </span>
          )}
        </div>

        <button
          type="submit"
          disabled={status === "sending"}
          aria-busy={status === "sending"}
          className="shrink-0 w-full sm:w-auto hover:bg-brand-dark cursor-pointer disabled:opacity-60 disabled:cursor-wait"
          style={{ padding: "10px 28px", borderRadius: 8, fontSize: 15, fontWeight: 600, color: "#fff", background: "#1a5276" }}
        >
          {status === "sending" ? t("footer.newsletter.sending") : t("footer.newsletter.subscribe")}
        </button>
      </div>

      {status === "sending" && slow && (
        <p role="status" style={{ fontSize: 13, color: "#6b7280" }}>
          {t("footer.newsletter.slow")}
        </p>
      )}
      {status === "success" && (
        <p role="status" style={{ fontSize: 13, color: "#1a5276", fontWeight: 600 }}>
          {t("footer.newsletter.success")}
        </p>
      )}
      {status === "error" && (
        <p role="alert" style={{ fontSize: 13, color: ERROR_RED, fontWeight: 600 }}>
          {serverMessage}
        </p>
      )}
    </form>
  );
}
