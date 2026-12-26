/**
 * contactPrefill.ts — let any page fill in the footer Contact form.
 *
 * The Contact form lives in the footer (id="contact") on every page. A page
 * calls openContactForm(...) and the form picks the topic, writes the message,
 * and the page scrolls down to it. Used by "Request a quote" on the Paints page.
 */

import type { EnquiryType } from "./subscribeApi";

export const PREFILL_EVENT = "bi:prefill-contact";

export interface ContactPrefill {
  enquiryType: EnquiryType;
  message: string;
}

export function openContactForm(prefill: ContactPrefill): void {
  window.dispatchEvent(new CustomEvent<ContactPrefill>(PREFILL_EVENT, { detail: prefill }));
  document.getElementById("contact")?.scrollIntoView({ behavior: "smooth", block: "start" });
}
