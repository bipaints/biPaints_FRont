# BI Paints Online Store — Phase 1: Plan, schema, sitemap, missing data

Status: **waiting for approval**. No application code is changed in this phase.
Date: 26 Dec 2026.

---

## 1. Where we start from (existing code)

| Area | What exists today | What we do with it |
|---|---|---|
| Frontend | React + Vite + TS in `frontend/apps/group-web`, custom router in `App.tsx`, site header/footer, PT Serif + Public Sans, Google-Translate based Hindi/Gujarati with `NoTranslate` | Keep. Store pages live inside this app. |
| Paints pages (uncommitted) | `/products/paints` Shade Studio (40 placeholder shades, SVG bucket + SVG room, enquiry form); `/products/paints/shop` industrial catalogue (22 products from the stock Excel, **no prices**) with cart → order *request* | Shade Studio grows into the store's live colour engine. The industrial quote flow stays as **"Industrial – request a quote"** until industrial prices exist. |
| Two CSS sets | `pc-*` (shop) and `ps-*` (studio) | Phase 2 merges them into one token-based design system (`store-*`). |
| Backend | FastAPI on Render (free plan), Neon Postgres, Resend email, slowapi rate limit, `catalog_*` tables (business, categories, products, shades, variants, stock, factories, quote requests, shade enquiries) | Reuse and extend (only additive, nullable columns). |
| Admin login | Careers: JWT, roles `owner` / `hr`, scrypt hashes, `careers_admins` table, main admin from env | New store roles on the **same login pattern**; careers keeps working unchanged. |
| Migrations | Alembic folder exists but is empty; tables made by `create_all()` at start-up | **Introduce Alembic in Phase 2** (baseline = today's tables). Payments need real migrations, not create_all. |

## 2. Decisions I need from you (my recommendation first)

1. **Customer login** — *Recommended: email one-time code (no password).* Phone OTP needs an SMS provider and **DLT registration (TRAI)** in India, which takes weeks; we can add phone OTP later. Guest checkout works either way.
2. **Store address** — *Recommended: keep `/products/paints/...`* (already in the sitemap and menu). Alternative: a short `/paints/...` or a subdomain `shop.bigroups.in`.
3. **Prices include GST?** — *Recommended: yes, prices shown incl. GST* (normal for consumer MRP in India), tax shown as a breakup on cart/invoice. Your CA must confirm the **HSN codes and GST rates**.
4. **Cash on delivery** — not in the brief, so *recommended: no COD* (Razorpay only) for launch.
5. **Industrial range** — keep as "request a quote", or put prices on it and sell it in the same cart?
6. **Hosting before payments (Phase 5)** — Render's free plan sleeps after 15 min; Razorpay webhooks and checkout then wait ~1 minute. *Recommended: Render Starter (paid) and a Render Cron Job* for expiring stock reservations, before going live (test mode can run on free).
7. **Invoices** — generate the PDF on demand from the saved order (no file storage needed). OK?

## 3. Page map (sitemap)

Base: `/products/paints` (see decision 2). ✱ = in `sitemap.xml`, 🔒 = login, ⛔ = `noindex`.

| URL | Page |
|---|---|
| `/products/paints` ✱ | Store home: search, hero with live Shade Studio, shop by category, popular shades, featured products, calculator, how to order, FAQ, contact |
| `/products/paints/shop` ✱ | All products; `?category=interior` etc. Filters: finish, pack size, price, surface; sorting; compare (max 3) |
| `/products/paints/c/{category}` ✱ | Category pages (only categories that have products): interior, exterior, primer, waterproofing, enamel, wood-finish, tools |
| `/products/paints/p/{product}` ✱ | Product: live bucket, shade, finish, pack, price, stock, qty, coverage, drying time, how to apply, technical sheet (PDF), related; `?shade=CODE` |
| `/products/paints/compare?ids=` ⛔ | Compare up to 3 products |
| `/products/paints/shades` ✱ | Shade catalogue: families, search by name/code, favourites |
| `/products/paints/shades/{code}` ✱ | One shade: large swatch, matching shades, products it is available in |
| `/products/paints/studio` ✱ | Full-screen visualiser: living room, bedroom, kitchen, exterior; all walls / accent wall; before/after slider |
| `/products/paints/calculator` ✱ | Paint calculator (also embedded on home and product pages) |
| `/products/paints/cart` ⛔ | Cart (guest or logged in), coupon, pincode check |
| `/products/paints/checkout` ⛔ | Address → tint/return confirmation → pay |
| `/products/paints/order/{number}` ⛔ | Order success / payment pending / payment failed + retry |
| `/products/paints/account` 🔒⛔ | Overview |
| `…/account/orders`, `…/account/orders/{number}` 🔒⛔ | Orders, tracking, invoice download |
| `…/account/addresses` 🔒⛔ | Address book |
| `…/account/favourites` 🔒⛔ | Saved shades and products |
| `…/account/messages` 🔒⛔ | Conversation threads |
| `/products/paints/login` ⛔ | Email code login |
| `/products/paints/contact` ✱, `/faq` ✱ | Contact, FAQ |
| `/products/paints/shipping` ✱, `/returns` ✱, `/privacy` ✱, `/terms` ✱ | Policies — **text left for you to approve** |
| `/products/paints/industrial` ✱ | Existing industrial catalogue (request a quote) |
| `/admin/store` 🔒⛔ | Admin (products, variants, shades + CSV import, stock, prices, coupons, orders, refunds, messages, customers) |

SEO: per-page title/description/Open Graph; `Product` + `Offer` JSON-LD **only when a real price exists** (no ratings/reviews markup — we have none); `BreadcrumbList`; sitemap generated from the database by a backend endpoint and copied at build.

## 4. How the main flows work

### 4.1 One shared selection
`selectedShade` + `finish` + `pack` + `product` live in one store-wide React context and in the URL (`?shade=`). Bucket, room, label, price, stock badge and "Add this shade to cart" all read it. Price/stock come from the server for the exact **variant** (product + finish + pack + base); the shade decides the **base** through the shade→base table.

### 4.2 Cart line
`variant_id` + `shade_id` + quantity. Same product in two shades = two lines. Cart is server-side (guest token cookie → merged into the customer's cart at login).

### 4.3 Checkout + Razorpay (Phase 5)
1. Browser sends `cart_id` + `address_id` (+ coupon code, tint/returns consent). Nothing about prices.
2. Server re-prices every line from the DB, applies coupon, shipping (pincode rule) and GST, **reserves stock** (30 min, conditional UPDATE so stock can't go below zero), creates `orders` row (`PENDING`) and a Razorpay order (amount in **paise**, `receipt` = our order number), and returns `razorpay_order_id`, amount, `key_id`.
3. Browser opens Razorpay Checkout.
4. On success the browser posts `razorpay_order_id`, `razorpay_payment_id`, `razorpay_signature`; server checks HMAC-SHA256(`order_id|payment_id`, key_secret), then **fetches the payment from Razorpay** and marks `PAID` only if `status=captured` and amount + currency match.
5. Webhook `/api/v1/payments/razorpay/webhook`: HMAC on the **raw body** with the webhook secret; `X-Razorpay-Event-Id` stored UNIQUE → duplicates ignored; handles `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`. Same "mark paid" function as step 4, so it is safe if both arrive, in any order.
6. Stock is reduced **once** (reservation `RESERVED → COMMITTED` in one transaction). Failure/expiry → `RELEASED`.
7. Edge cases: popup closed → order stays `PENDING`, "Try again" reuses it; payment failed → retry with a new attempt; browser closed after paying → webhook marks it paid and emails the customer; **late capture after the reservation expired** → re-reserve; if out of stock → automatic full refund + admin alert; price changed since cart → checkout shows the new price and asks to confirm.
8. Secrets (`RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) only in Render env. We never see or store card/UPI/bank data. **Test keys until you approve live.**

### 4.4 Orders
Status: `PENDING → PAID → MIXING → PACKED → SHIPPED → DELIVERED`; `CANCELLED` (from PENDING/PAID, PAID needs refund); `REFUNDED` (full) — partial refunds recorded without changing status. Every change goes into `order_status_history`. Payment status is kept separately in `payments`.

### 4.5 Messages
"Message us" on every page carries the current product + shade. Guests: name, phone, message (+ optional email). Logged-in: threads. Saved first, email to the team afterwards (failure only logged). Rate limit + honeypot. Admin inbox with unread count, assign, open/closed. Optional WhatsApp link (number from you).

### 4.6 Security rules
Every admin endpoint checks the role on the server. Every customer endpoint filters by `customer_id` from the token (never from the request). All tables carry `business_id`; every query filters by it.

## 5. Database schema

Conventions: Postgres (Neon); money as **integer paise** (`BIGINT`); times `TIMESTAMPTZ` UTC; every new table has `business_id → catalog_businesses.id`; `created_at`/`updated_at`; text enums checked with `CHECK` constraints. **SAMPLE** data carries `is_sample = true`; the server refuses to create a payable order containing a sample item when `ENVIRONMENT=production`.

### 5.1 Existing tables — additive, nullable columns only
| Table | New columns |
|---|---|
| `catalog_categories` | `kind` (`retail`/`industrial`), `description`, `image_url`, `is_active` |
| `catalog_products` | `kind`, `short_text`, `surfaces` (text[]: interior wall, exterior wall, wood, metal, …), `coverage_min/max_sqft_per_l`, `coats_recommended`, `touch_dry`, `recoat_after`, `how_to_apply`, `tds_url`, `is_tintable`, `is_featured`, `seo_title`, `seo_description`, `is_sample` |
| `catalog_shades` | `name_hi`, `family`, `lrv`, `is_popular`, `sort_order`, `is_sample` |
| `catalog_variants` | `finish`, `base_code`, `mrp_paise`, `price_paise`, `hsn`, `gst_rate_bp` (basis points, e.g. 1800), `weight_g`, `is_sample` |
| `catalog_stock` | (already has `quantity` + `reserved`) add `CHECK (reserved <= quantity AND quantity >= 0)` |

### 5.2 New tables
| Table | Key columns | Notes |
|---|---|---|
| `store_product_media` | product_id, url, alt, sort | Product photos (when supplied) |
| `store_shade_bases` | product_id, shade_id, base_code | Which base a shade is tinted from, per product |
| `store_customers` | email UNIQUE per business, phone, name, email_verified_at, status | |
| `store_login_codes` | email, code_hash, expires_at, attempts, used_at | Email OTP, 10 min, 5 tries |
| `store_addresses` | customer_id, name, phone, line1, line2, landmark, city, state, pincode, gstin, is_default | |
| `store_favourites` | customer_id, shade_id NULL, product_id NULL | UNIQUE per item |
| `store_carts` | uuid, customer_id NULL, guest_token_hash, coupon_id, status (`active/ordered/merged`) | |
| `store_cart_lines` | cart_id, variant_id, shade_id NULL, quantity | UNIQUE (cart_id, variant_id, shade_id) |
| `store_pincode_rules` | pincode_prefix, serviceable, shipping_paise, free_above_paise, eta_days_min/max | Rules come from you |
| `store_coupons` | code UNIQUE, type (`percent/fixed`), value, min_order_paise, max_discount_paise, starts_at, ends_at, usage_limit, per_customer_limit, active | |
| `store_coupon_redemptions` | coupon_id, order_id, customer_id | |
| `store_orders` | number UNIQUE (`BIP-2027-000123`), customer_id NULL, guest_email, guest_phone, address snapshot (JSONB), status, subtotal/discount/shipping/cgst/sgst/igst/total (paise), currency `INR`, tint_consent_at, returns_policy_version, coupon_code, expires_at, paid_at | |
| `store_order_lines` | order_id, variant_id, sku, product_name, finish, pack, base_code, shade_code, shade_name, shade_hex, unit_price_paise, quantity, gst_rate_bp, line_total_paise | Everything copied at order time |
| `store_order_status_history` | order_id, from_status, to_status, admin_id NULL, note | |
| `store_stock_reservations` | variant_id, factory_id, order_id, quantity, status (`reserved/committed/released`), expires_at | |
| `store_payments` | order_id, razorpay_order_id UNIQUE, razorpay_payment_id UNIQUE NULL, amount_paise, currency, status (`created/authorized/captured/failed/refunded`), method, error_code, error_description | No card/UPI details |
| `store_webhook_events` | event_id UNIQUE, event_type, received_at, processed_at, result | Duplicate protection |
| `store_refunds` | payment_id, razorpay_refund_id UNIQUE, amount_paise, status, reason, admin_id | |
| `store_shipments` | order_id, carrier, tracking_number, tracking_url, shipped_at, delivered_at | |
| `store_invoice_numbers` | order_id UNIQUE, number UNIQUE, issued_at | Gap-free sequence per financial year |
| `store_message_threads` | customer_id NULL, guest_name, guest_phone, guest_email, product_id NULL, shade_id NULL, page_url, status (`open/closed`), assigned_admin_id, last_message_at, unread_admin, unread_customer | |
| `store_messages` | thread_id, sender (`customer/guest/admin`), admin_id NULL, body | |
| `store_admins` | email UNIQUE, name, password_hash (scrypt, same as careers), role (`owner/manager/support`), active | Main store admin from env, like careers |
| `store_audit_log` | admin_id, action, entity, entity_id, data JSONB | Every admin change |
| `store_idempotency_keys` | key, scope, request_hash, response JSONB, expires_at | Double-click on Pay |

## 6. Missing data (everything else will be "SAMPLE" until you send it)

**Products & prices** — 1. product list for each category (Interior, Exterior, Primer, Waterproofing, Enamel, Wood Finish, Tools); 2. finishes per product; 3. pack sizes; 4. bases (e.g. white / pastel / deep) and which shades use which base; 5. **MRP and selling price per variant**; 6. HSN code + GST rate (from your CA); 7. weight per pack (for shipping); 8. stock per variant per factory; 9. product photos; 10. technical data sheets (PDF): coverage, drying time, recoat time, how to apply; 11. sample/swatch product + price (if you sell one).

**Shades** — 12. shade card: code, English name, Hindi name, hex (measured), family, finishes; 13. popular shades list.

**Visualiser** — 14. room photos with plain light walls: living room, bedroom, kitchen, exterior (~1600×1000); 15. **one black-and-white mask per wall** in each photo (for "accent wall"), plus an "all walls" mask.

**Business & legal** (Consumer Protection (E-Commerce) Rules 2020 and the DPDP Act 2023 require several of these) — 16. legal entity name, registered address, **GSTIN**; 17. grievance officer name + contact; 18. customer care phone/email/hours; 19. shipping rules: serviceable pincodes/zones, charges, free-shipping threshold, delivery times, which carrier; 20. note: solvent-based paints may be restricted by some couriers (flammable) — confirm with your carrier; 21. return, refund, cancellation, shipping, privacy and terms policies (I will draft structure only, text for your/lawyer's approval); 22. tinted-paint "mixed to order" wording.

**Accounts & keys** — 23. Razorpay **test** key_id + key_secret, webhook secret (set in Render only); 24. admin emails + roles; 25. WhatsApp number (optional); 26. coupons you want (if any).

## 7. Phases and what each delivers

| Phase | Delivers | Main risk |
|---|---|---|
| 2 | Alembic baseline + new columns; one design system; store home; bucket (pack-size proportions 1/4/10/20 L) and room visualiser (4 rooms, accent wall, before/after) with SAMPLE data | Needs room photos + masks for the real look |
| 3 | Shop + filters + compare, product page, shade catalogue + shade pages, favourites (local until Phase 4), calculator → add all packs to cart | Needs prices for real data |
| 4 | Email-code login, guest cart, cart merge, addresses, pincode check, coupons, checkout up to "Pay" | |
| 5 | Razorpay test mode: orders, payments, webhook, reservations, expiry job, retries, refunds | Render free plan sleeps |
| 6 | Messages + admin (catalogue, CSV import, stock, prices, coupons, orders, refunds, inbox, customers) | |
| 7 | Full test run (all cases in the brief), accessibility, SEO, launch checklist | |

Each phase ends with: files changed, migrations, environment variables, test steps, and a stop for your approval.

## 8. Before Phase 2

- **Commit and deploy the current work** (Shade Studio, industrial shop, order requests, shade enquiries): it is still uncommitted, and Render still runs old backend code (the Delete-button fix also waits for a Render manual deploy).
- Answer the 7 decisions in section 2.
