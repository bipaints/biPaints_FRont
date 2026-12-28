/**
 * commerce.ts — shop-wide switches for the /ecommerce hub and the shops.
 *
 * ONLINE_PAYMENTS_ENABLED: online payment (e.g. Razorpay) is OFF. Customers send an
 * order request / enquiry and the sales team replies with a quotation. To turn it on
 * later, add the payment integration first, then set VITE_ONLINE_PAYMENTS=true in
 * Netlify (Site configuration -> Environment variables) and redeploy.
 * Nothing on the site may say "pay online" while this is false.
 */
export const ONLINE_PAYMENTS_ENABLED = import.meta.env.VITE_ONLINE_PAYMENTS === 'true';
