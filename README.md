# BI Group Platform

Monorepo for the BI Group of Companies (Jodhpur, Rajasthan): the corporate website,
the business storefronts, the admin panel, the driver app and one shared Django backend.

## Layout

```
frontend/
  apps/
    group-web/     BI Group corporate website (React + Vite)
    storefront/    (planned) one codebase serving all business storefronts, themed by domain
    admin/         (planned) central admin panel
    driver/        (planned) driver PWA
  packages/        (planned) shared code: ui/, api-client/
backend/           (planned) Django 5.2 project, PostgreSQL 16, Celery + Redis
.github/workflows/ (planned) CI
pnpm-workspace.yaml
```

## Requirements

- Node.js >= 20.19
- pnpm 10 (pinned in `package.json` → `packageManager`; enable with `corepack enable pnpm`)

## Frontend commands (run from the repo root)

```bash
pnpm install              # install every JS workspace package
pnpm dev:group-web        # corporate site on http://localhost:3000
pnpm build:group-web      # production build → frontend/apps/group-web/dist
pnpm build                # build every app/package that has a build script
```

Run any script of one app with `pnpm --filter @bi/group-web <script>`.

## Deployment notes

- Vercel project for the corporate site: **Root Directory = `frontend/apps/group-web`**.
