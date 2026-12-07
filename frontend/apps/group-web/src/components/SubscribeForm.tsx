/**
 * SubscribeForm.tsx — full "Subscribe / Contact" form (React + TypeScript).
 *
 * Usage (e.g. on a future Contact page):
 *   import SubscribeForm from "../components/SubscribeForm";
 *   <SubscribeForm />
 *
 * - Sends to `${VITE_API_URL}/api/subscribe` via src/lib/subscribeApi.ts
 * - Button is disabled while sending; success/error message below the form
 * - Form is cleared only after a successful submit
 * - Includes the hidden "website" honeypot field for spam bots
 *
 * Text is plain English: the site's in-browser translator translates it.
 */

import { useState, type ChangeEvent, type FormEvent } from "react";
import { submitSubscribe, type SubscribePayload } from "../lib/subscribeApi";

type Status = "idle" | "sending" | "success" | "error";

const EMPTY_FORM: Required<SubscribePayload> = {
  name: "",
  email: "",
  phone: "",
  city: "",
  query: "",
  website: "", // honeypot
};

const inputClass =
  "w-full bg-white outline-none placeholder:text-[#999] focus:border-brand rounded-lg border border-[#d1c9b8] px-4 py-3.5 text-sm text-ink-dark";

export default function SubscribeForm() {
  const [form, setForm] = useState(EMPTY_FORM);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");
  // Field name -> error text from the backend (422)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // One change handler for every input, using the input's `name` attribute.
  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    setFieldErrors((errs) => ({ ...errs, [name]: "" }));
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (status === "sending") return;
    setStatus("sending");
    setMessage("");
    setFieldErrors({});

    const result = await submitSubscribe({
      ...form,
      // Send empty optional fields as undefined (= not given)
      phone: form.phone || undefined,
      city: form.city || undefined,
    });

    if (result.ok) {
      setForm(EMPTY_FORM);
      setStatus("success");
      setMessage(result.message);
    } else {
      setStatus("error");
      setMessage(result.message);
      setFieldErrors(Object.fromEntries(result.fieldErrors.map((err) => [err.field, err.message])));
    }
  };

  const errorFor = (field: keyof SubscribePayload) =>
    fieldErrors[field] ? (
      <span className="text-xs text-red-700" role="alert">
        {fieldErrors[field]}
      </span>
    ) : null;

  return (
    <form onSubmit={handleSubmit} className="relative flex flex-col gap-4 max-w-xl">
      {/* Honeypot: hidden from people (and screen readers), visible to bots. */}
      <div aria-hidden="true" className="absolute left-[-10000px] h-px w-px overflow-hidden">
        <label>
          Website
          <input type="text" name="website" tabIndex={-1} autoComplete="off" value={form.website} onChange={handleChange} />
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm font-semibold text-ink-dark">
        Name *
        <input name="name" value={form.name} onChange={handleChange} required minLength={2} maxLength={100} placeholder="First and last name" className={inputClass} />
        {errorFor("name")}
      </label>

      <label className="flex flex-col gap-1 text-sm font-semibold text-ink-dark">
        Email *
        <input type="email" name="email" value={form.email} onChange={handleChange} required placeholder="you@example.com" className={inputClass} />
        {errorFor("email")}
      </label>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="flex flex-col gap-1 text-sm font-semibold text-ink-dark">
          Phone
          <input
            type="tel"
            name="phone"
            value={form.phone}
            onChange={handleChange}
            inputMode="tel"
            placeholder="+91XXXXXXXXXX"
            title="+91XXXXXXXXXX or 10 digits (checked by the server)"
            className={inputClass}
          />
          {errorFor("phone")}
        </label>

        <label className="flex flex-col gap-1 text-sm font-semibold text-ink-dark">
          City
          <input name="city" value={form.city} onChange={handleChange} maxLength={100} placeholder="Jodhpur" className={inputClass} />
          {errorFor("city")}
        </label>
      </div>

      <label className="flex flex-col gap-1 text-sm font-semibold text-ink-dark">
        Your query *
        <textarea
          name="query"
          value={form.query}
          onChange={handleChange}
          required
          minLength={5}
          maxLength={2000}
          rows={5}
          placeholder="Tell us what you need"
          className={inputClass}
        />
        {errorFor("query")}
      </label>

      <button
        type="submit"
        disabled={status === "sending"}
        aria-busy={status === "sending"}
        className="self-start rounded-lg bg-brand px-8 py-3.5 text-[15px] font-semibold text-white hover:bg-brand-dark cursor-pointer disabled:opacity-60 disabled:cursor-wait"
      >
        {status === "sending" ? "Sending…" : "Submit"}
      </button>

      {status === "success" && (
        <p role="status" className="text-sm font-semibold text-brand">
          {message}
        </p>
      )}
      {status === "error" && (
        <p role="alert" className="text-sm font-semibold text-red-700">
          {message}
        </p>
      )}
    </form>
  );
}
