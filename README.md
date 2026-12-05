# BI Group Platform

One corporate website. Six business storefronts. One shared platform underneath.

## Architecture

```mermaid
flowchart TB
    CORP["BI Group Corporate Website"]
    CORP --> ENG["BI Engineering"] & HOM["BI Homeopathic"] & AGR["BI Agriculture"] & ELE["BI Electronics"] & MOD["BI Modular / Interiors"] & PNT["BI Paints"]
    ENG & HOM & AGR & ELE & MOD & PNT --> PLATFORM["Shared Commerce & Operations Platform"]
    ADMIN["Central Admin Panel"] <--> PLATFORM
    PLATFORM --> DB[("Shared Database")]
```

- **Corporate Website** – group identity hub, no checkout.
- **Storefronts** – own branding and domain, no separate backend.
- **Shared Platform** – one backend for all businesses.
- **Shared Database** – all data in one place, kept apart by business.
- **Admin Panel** – manage every business from one screen.

Adding a new business = adding a new storefront, not a new backend.

## How each business sells

| Business | Type |
|---|---|
| BI Paints, BI Agriculture | B2C + B2B (consumers and dealers) |
| BI Electronics, BI Modular / Interiors | B2C catalogue |
| BI Homeopathic | Needs regulatory review before checkout |
| BI Engineering | B2B enquiry / quote only, no cart |

All six use the same commerce engine: catalog, pricing, cart, checkout, payments, inventory, delivery.

## Folders

```
frontend/apps/group-web   Corporate website (React + Vite)
backend/                  Shared backend
deploy/                   Deployment config
```

## Run

```bash
pnpm install
pnpm dev:group-web     # http://localhost:3000
pnpm build:group-web
```

Needs Node.js >= 20.19 and pnpm 10.
