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

## Run the website

```bash
pnpm install
pnpm dev:group-web     # http://localhost:3000
pnpm build:group-web
```

Needs Node.js >= 20.19 and pnpm 10.

---

# Subscribe / Contact form → email (FastAPI backend)

When a visitor submits the **Subscribe / Contact** form, the website sends the
details to a small FastAPI backend, which emails them to **info@bipaints.com**.

```
Browser (Netlify)  --POST /api/subscribe-->  FastAPI (Render now, AWS later)  --email-->  info@bipaints.com
```

Contents:

1. [Folder structure](#1-folder-structure)
2. [Local setup](#2-local-setup)
3. [Email setup](#3-email-setup)
4. [Deploy the backend on Render](#4-deploy-the-backend-on-render)
5. [Deploy the frontend on Netlify](#5-deploy-the-frontend-on-netlify)
6. [Move the backend to AWS Lightsail (Mumbai)](#6-move-the-backend-to-aws-lightsail-mumbai)
7. [Testing checklist and common errors](#7-testing-checklist-and-common-errors)

---

## 1. Folder structure

```
Front_BiPaints/                       <- one GitHub repo ("monorepo")
├── frontend/
│   ├── apps/group-web/               React + Vite + TypeScript website
│   │   ├── src/components/Footer.jsx       newsletter form (wired to the API)
│   │   ├── src/components/SubscribeForm.tsx full contact form (reusable)
│   │   ├── src/lib/subscribeApi.ts         the ONE place that calls the API
│   │   ├── src/types/env.d.ts              types for VITE_API_URL
│   │   └── .env.example                    VITE_API_URL=http://localhost:8000
│   └── examples/subscribe-form.html  same form in plain HTML + JavaScript
├── backend/                          FastAPI API
│   ├── app/
│   │   ├── main.py                   creates the app: CORS, rate limit, error handlers
│   │   ├── config.py                 reads environment variables (.env)
│   │   ├── schemas.py                form fields + validation rules
│   │   ├── rate_limit.py             slowapi limiter (5 per IP per 10 min)
│   │   ├── routes/subscribe.py       POST /api/subscribe
│   │   ├── services/email_service.py ALL email logic (smtp / brevo / console)
│   │   └── templates/                HTML emails (team + auto-reply)
│   ├── tests/                        pytest tests (email is mocked)
│   ├── requirements.txt
│   └── .env.example                  every variable explained
├── deploy/
│   ├── lightsail/bipaints-api.service  systemd service (AWS)
│   └── nginx/api.bipaints.com.conf     Nginx reverse proxy (AWS)
├── netlify.toml                      Netlify build settings (frontend)
├── render.yaml                       Render Blueprint (backend)
├── .gitignore                        keeps .env, .venv, node_modules out of Git
└── README.md
```

**Why are frontend and backend separate folders in one repo?**

- They are **two different programs**: the frontend is static files (HTML/JS/CSS)
  served by Netlify; the backend is a Python server that runs all the time.
- They are **deployed separately**: Netlify only looks at `frontend/`, Render
  only looks at `backend/` (its "Root Directory"). A change to one does not
  break the other.
- Keeping them in **one repo** means one place for code, one history, and a
  frontend change + backend change can go in the same commit.

**Why are the secrets not in the code?** Passwords live in `backend/.env`
(locally) or in the hosting dashboard. `.env` is in `.gitignore`, so it is
never pushed to GitHub. `.env.example` is the template that *is* committed.

---

## 2. Local setup

You need **Python 3.11+** (check: `python --version`) and Node.js 20.19+.

### 2.1 Backend

Open a terminal in the repo folder.

```powershell
cd backend

# 1. Create a virtual environment (a private folder of Python packages for this project)
python -m venv .venv

# 2. Activate it
.venv\Scripts\Activate.ps1          # Windows PowerShell
# source .venv/bin/activate         # macOS / Linux / Git Bash

# 3. Install the packages
pip install -r requirements.txt

# 4. Create your .env from the template, then open it and fill the values
copy .env.example .env              # Windows   (macOS/Linux: cp .env.example .env)
```

> If PowerShell says "running scripts is disabled", run once:
> `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

For a first test you can keep `EMAIL_PROVIDER=console`: no email is sent; the
email is printed in the terminal instead. Later switch to `smtp` (section 3).

```powershell
# 5. Start the server (auto-reloads when you save a file)
uvicorn app.main:app --reload
```

You should see `Uvicorn running on http://127.0.0.1:8000`.

### 2.2 Try it

- Open **http://localhost:8000/health** → `{"status":"ok"}`
- Open **http://localhost:8000/docs** → interactive docs. Click
  **POST /api/subscribe → Try it out → Execute**.
- Or with curl (Git Bash / macOS / Linux):

```bash
curl -X POST http://localhost:8000/api/subscribe \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","phone":"9876543210","city":"Jodhpur","query":"Testing the website form"}'
```

PowerShell version:

```powershell
Invoke-RestMethod -Method Post -Uri http://localhost:8000/api/subscribe -ContentType "application/json" `
  -Body '{"name":"Test User","email":"test@example.com","query":"Testing the website form"}'
```

Expected answer: `{"success":true,"message":"Thank you! We have received your query ..."}`

### 2.3 Run the tests

```powershell
cd backend
pytest
```

The tests never send real email (the email function is replaced by a fake).
They cover: valid submit, invalid email, field rules, honeypot, email failure,
rate limit, CORS, and the SMTP/Brevo providers.

### 2.4 Frontend

```powershell
cd frontend/apps/group-web
copy .env.example .env.local        # contains VITE_API_URL=http://localhost:8000
cd ../../..
pnpm install
pnpm dev:group-web                  # http://localhost:3000
```

Scroll to the footer, fill the newsletter form, click **Subscribe**. With
`EMAIL_PROVIDER=console` the email appears in the backend terminal.

> After changing `.env.local` restart `pnpm dev` (Vite reads it only at start).

The plain-HTML example is in `frontend/examples/subscribe-form.html` (how to
run it is written at the top of that file).

---

## 3. Email setup

Choose a provider with `EMAIL_PROVIDER` in `backend/.env`. The code does not
change; `app/services/email_service.py` handles all of them.

| Where the backend runs | Use |
|---|---|
| Your laptop | `console` (no mail) or `smtp` (Zoho) |
| Render **free** plan (testing) | `resend` — Render free blocks SMTP ports 25/465/587 |
| Render **free** plan (production) | `brevo` or `resend` with your verified domain |
| AWS Lightsail | `smtp` (Zoho) — ports 465/587 work there |

### 3.1 Zoho Mail (SMTP) — our main option

1. Log in to Zoho Mail as the mailbox that will **send** (e.g. `info@bipaints.com`).
2. If 2-factor authentication is on (recommended): **Zoho Accounts → Security →
   App Passwords → Generate New Password**, name it "BI Paints website", copy it.
3. In `backend/.env`:

```ini
EMAIL_PROVIDER=smtp
SMTP_HOST=smtppro.zoho.com     # paid/organisation account (custom domain)
SMTP_PORT=465
SMTP_SECURITY=ssl
SMTP_USERNAME=info@bipaints.com
SMTP_PASSWORD=<the app password>
EMAIL_FROM=                    # empty = same as SMTP_USERNAME
```

Which host? It depends on your Zoho data centre and account type:

| Account | Host |
|---|---|
| Organisation (custom domain), zoho.com | `smtppro.zoho.com` |
| Organisation, India data centre (zoho.in) | `smtppro.zoho.in` |
| Free personal account | `smtp.zoho.com` / `smtp.zoho.in` |

If login fails, look at your Zoho Mail URL (`mail.zoho.com` or `mail.zoho.in`)
and try the matching host. Port 587 also works with `SMTP_SECURITY=starttls`.

### 3.2 Gmail (App Password)

1. Google Account → **Security** → turn on **2-Step Verification**.
2. Google Account → search **App passwords** → create one ("BI Paints website").
   You get a 16-letter password.
3. `.env`:

```ini
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_SECURITY=starttls
SMTP_USERNAME=yourname@gmail.com
SMTP_PASSWORD=abcdefghijklmnop    # the app password, without spaces
```

Gmail always sends "from" the Gmail address. Fine for testing; use the business
mailbox in production.

### 3.3 Hostinger mail

```ini
EMAIL_PROVIDER=smtp
SMTP_HOST=smtp.hostinger.com
SMTP_PORT=465
SMTP_SECURITY=ssl
SMTP_USERNAME=info@bipaints.com
SMTP_PASSWORD=<mailbox password>
```

### 3.4 Brevo (HTTPS API) — use this on Render free

Brevo sends over HTTPS (port 443), which hosts never block. Free plan: 300 emails/day.

1. Sign up at brevo.com.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender** → `info@bipaints.com`.
   Brevo emails a confirmation link to that mailbox; click it.
3. Better deliverability (less spam): **Domains → Add domain → bipaints.com**
   and add the DKIM/SPF/DMARC DNS records Brevo shows (you need access to the
   domain's DNS for this).
4. **SMTP & API → API Keys → Generate a new API key**. Copy it (shown once).
5. `.env` (or Render's environment variables):

```ini
EMAIL_PROVIDER=brevo
BREVO_API_KEY=xkeysib-....
EMAIL_FROM=info@bipaints.com     # must be the verified sender
```

### 3.5 Resend (HTTPS API) — easiest free option for TESTING

Free plan: 3,000 emails/month (100/day). No sender or domain verification
needed for testing.

1. Sign up at resend.com **with `info@bipaints.com`** (the inbox that should
   receive the form mails). Confirm the sign-up mail in Zoho.
2. **API Keys → Create API Key** → permission "Sending access" → copy it (`re_...`).
3. `.env` (or Render's environment variables):

```ini
EMAIL_PROVIDER=resend
RESEND_API_KEY=re_....
EMAIL_TO=info@bipaints.com
EMAIL_FROM=                      # empty = onboarding@resend.dev (test sender)
SEND_AUTO_REPLY=false            # test mode can't mail customers, see below
```

**Test-mode limit:** without a verified domain, Resend only delivers to the
email address you signed up with. That is fine for the team email
(`EMAIL_TO=info@bipaints.com`), but auto-replies to customers would fail
(the team email still arrives; the failure is only logged). For production,
verify `bipaints.com` under **Domains** and set `EMAIL_FROM=info@bipaints.com`.

### 3.6 Auto-reply to the customer

`SEND_AUTO_REPLY=true` also sends "Thank you, we received your query" to the
customer. If the auto-reply fails, the customer still sees success (the team
email already went out); the failure is only logged.

---

## 4. Deploy the backend on Render

1. Push the repo to GitHub.
2. render.com → **New → Web Service** → connect the GitHub repo.
3. Fill in:

| Setting | Value |
|---|---|
| Name | `bipaints-api` |
| Region | Singapore (closest to India) |
| Branch | `main` |
| **Root Directory** | `backend` |
| Runtime | Python 3 |
| **Build Command** | `pip install -r requirements.txt` |
| **Start Command** | `uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers --forwarded-allow-ips="*"` |
| Instance Type | Free |

4. **Environment → Add environment variables** (copy from `.env.example`):

```
PYTHON_VERSION=3.12.8
ENVIRONMENT=production
EMAIL_PROVIDER=resend                     # testing (see 3.5); or brevo (see 3.4)
RESEND_API_KEY=<your re_... key>
EMAIL_TO=info@bipaints.com
SEND_AUTO_REPLY=false
ALLOWED_ORIGINS=http://localhost:3000     # update after step 5 with the Netlify URL
```

Using Brevo instead: `EMAIL_PROVIDER=brevo`, `BREVO_API_KEY=...`,
`EMAIL_FROM=info@bipaints.com` (verified sender).

5. **Advanced → Health Check Path** = `/health`.
6. **Create Web Service**. Wait for "Live", then open
   `https://bipaints-api.onrender.com/health` → `{"status":"ok"}`.

**Easier alternative: Blueprint.** Render → **New → Blueprint** → pick this
repo → Render reads `render.yaml` from the repo root and fills in all the
settings above itself. You only type `ALLOWED_ORIGINS`, `RESEND_API_KEY` and
`EMAIL_TO`, then click **Apply**.

**Cold start note:** the free plan sleeps after ~15 minutes without traffic.
The next request wakes it up, which takes **30–60 seconds**. The frontend waits
up to 60 s, so the form still works, just slowly the first time. Fixes: a paid
Render plan, a free uptime pinger hitting `/health` every 10 min, or the AWS
move (section 6).

**Why not Zoho SMTP on Render?** Render's free web services block outbound
SMTP ports (25, 465, 587). You would see `SMTP error ... timed out` or
`Network is unreachable` in the logs. Use Brevo there.

---

## 5. Deploy the frontend on Netlify

The repo already has `netlify.toml` at the root. It builds the pnpm workspace
from the root (pnpm needs the root `pnpm-workspace.yaml`), so:

| Setting | Value |
|---|---|
| **Base directory** | *(empty — repo root, as set in netlify.toml)* |
| **Build command** | `pnpm --filter @bi/group-web build` |
| **Publish directory** | `frontend/apps/group-web/dist` |

Steps:

1. app.netlify.com → **Add new site → Import an existing project** → GitHub → this repo.
   Netlify reads the settings above from `netlify.toml`.
2. **Site configuration → Environment variables → Add**:
   `VITE_API_URL` = `https://bipaints-api.onrender.com` (no trailing slash).
3. **Deploys → Trigger deploy → Deploy site** (Vite bakes `VITE_API_URL` into
   the build, so every change to it needs a new deploy).
4. Copy your Netlify URL, e.g. `https://bipaints.netlify.app`.
5. Back in **Render → Environment**, set
   `ALLOWED_ORIGINS=https://bipaints.netlify.app` → Save (Render restarts).
   Several origins? Separate with commas. No trailing `/`.
6. Open the Netlify site, submit the form, check the inbox.

> Using the plain-HTML version instead? Put the Render URL in its
> `<meta name="api-url">` tag and deploy the file as a static site.

---

## 6. Move the backend to AWS Lightsail (Mumbai)

Do this once the `bipaints.com` domain is ready. The API will live at
`https://api.bipaints.com`. **No Python code changes**, only settings.

### 6.1 Create the server

1. AWS console → **Lightsail** → **Create instance**.
2. Region: **Mumbai (ap-south-1)**. Platform: **Linux/Unix**. Blueprint:
   **OS Only → Ubuntu 24.04 LTS**.
3. Plan: **$7/month (1 GB RAM, 2 vCPU, 40 GB SSD)**. Name: `bipaints-api`. **Create**.
4. **Networking tab → Create static IP** → attach it to `bipaints-api`.
   (Without a static IP, the address changes when the instance restarts.)
5. Same tab → **IPv4 Firewall** → add rule **HTTPS (443)**. SSH (22) and HTTP (80)
   are open by default.

### 6.2 Point the domain

At your domain's DNS provider (where you bought bipaints.com, or a Lightsail DNS zone):

| Type | Name | Value | TTL |
|---|---|---|---|
| A | `api` | `<your static IP>` | 300 |

Check (may take a few minutes): `nslookup api.bipaints.com` should show the static IP.

### 6.3 Install everything

Lightsail → instance → **Connect using SSH** (browser terminal). Then:

```bash
# System packages
sudo apt update && sudo apt upgrade -y
sudo apt install -y python3 python3-venv python3-pip git nginx certbot python3-certbot-nginx

# Get the code
cd /home/ubuntu
git clone https://github.com/<your-account>/<your-repo>.git bipaints
cd bipaints/backend

# Python packages (includes gunicorn + uvicorn-worker on Linux)
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt

# Settings
cp .env.example .env
nano .env        # fill in values, then Ctrl+O, Enter, Ctrl+X to save and exit
chmod 600 .env   # only the ubuntu user can read the secrets
```

> Private repo? Create a GitHub **deploy key** or a fine-grained token with
> read-only access to this repo, and use that for `git clone`.

Production `.env` on Lightsail (Zoho SMTP works here):

```ini
ENVIRONMENT=production
ENABLE_DOCS=false
ALLOWED_ORIGINS=https://bipaints.com,https://www.bipaints.com,https://bipaints.netlify.app
EMAIL_PROVIDER=smtp
SMTP_HOST=smtppro.zoho.com
SMTP_PORT=465
SMTP_SECURITY=ssl
SMTP_USERNAME=info@bipaints.com
SMTP_PASSWORD=<zoho app password>
EMAIL_TO=info@bipaints.com
SEND_AUTO_REPLY=false
```

Quick test before making it a service:

```bash
uvicorn app.main:app --host 127.0.0.1 --port 8000
# in a second SSH window:  curl http://127.0.0.1:8000/health
# Ctrl+C to stop
```

### 6.4 Run it as a service (Gunicorn + Uvicorn workers)

`systemd` starts the app on boot and restarts it if it crashes. Gunicorn runs
2 Uvicorn worker processes (right for 1 GB RAM).

```bash
sudo cp /home/ubuntu/bipaints/deploy/lightsail/bipaints-api.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now bipaints-api
sudo systemctl status bipaints-api       # should say "active (running)"
curl http://127.0.0.1:8000/health
```

Logs: `sudo journalctl -u bipaints-api -f`

### 6.5 Nginx reverse proxy

Nginx receives public traffic on port 80/443 and forwards it to Gunicorn on
`127.0.0.1:8000`.

```bash
sudo cp /home/ubuntu/bipaints/deploy/nginx/api.bipaints.com.conf /etc/nginx/sites-available/
sudo ln -s /etc/nginx/sites-available/api.bipaints.com.conf /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t                    # must say "syntax is ok"
sudo systemctl reload nginx
curl http://api.bipaints.com/health
```

### 6.6 Free SSL (HTTPS) with Certbot

```bash
sudo certbot --nginx -d api.bipaints.com
# enter an email, accept terms, choose "redirect HTTP to HTTPS" if asked
sudo certbot renew --dry-run     # checks that auto-renewal works
```

Certificates renew automatically. Test: `https://api.bipaints.com/health`.

### 6.7 Switch the frontend over

1. Netlify → Environment variables → `VITE_API_URL=https://api.bipaints.com` → **redeploy**.
2. Make sure `ALLOWED_ORIGINS` in the server's `.env` lists the site's real
   address(es), then `sudo systemctl restart bipaints-api`.
3. Submit the form on the live site and check the inbox.
4. When everything works for a few days, delete the Render service.

### 6.8 Update the code later

```bash
cd /home/ubuntu/bipaints && git pull
source backend/.venv/bin/activate && pip install -r backend/requirements.txt
sudo systemctl restart bipaints-api
```

### 6.9 AWS Budgets alert (do not skip)

So a mistake never surprises you on the bill:

1. AWS console → **Billing and Cost Management → Budgets → Create budget**.
2. **Use a template → Monthly cost budget**.
3. Amount: e.g. **$10**. Email: your address. **Create budget**.
   AWS emails you at 85% and 100% of the amount (actual and forecasted).

---

## 7. Testing checklist and common errors

### Checklist (after every deploy)

- [ ] `GET <api>/health` → `{"status":"ok"}`
- [ ] Valid form on the live site → success message, form clears, mail in inbox
- [ ] Email subject: `New Subscribe/Query from <name> – BI Paints Website`
- [ ] Pressing **Reply** in the inbox replies to the customer
- [ ] Time in the email is in IST
- [ ] Invalid email → red error message, nothing sent
- [ ] Button shows "Sending…" and cannot be double-clicked
- [ ] 6 quick submits → the 6th says "Too many requests"
- [ ] Auto-reply arrives (only if `SEND_AUTO_REPLY=true`)
- [ ] `pytest` passes locally

### Common errors

**CORS error** (browser console: *"blocked by CORS policy: No
'Access-Control-Allow-Origin' header"*)
- The site's address is not in `ALLOWED_ORIGINS`. Add it **exactly**: scheme +
  domain, no trailing slash: `https://bipaints.netlify.app`, not
  `https://bipaints.netlify.app/`. `www` and non-`www` are different origins.
- Restart the backend after changing it (Render restarts on save).
- A crashed backend (500 before CORS headers) or wrong `VITE_API_URL` can also
  *look* like a CORS error. Open `<api>/health` directly first.

**422 Unprocessable Content**
- The data failed validation. The response says which field:
  `{"errors":[{"field":"email","message":"value is not a valid email address..."}]}`.
- Rules: name 2–100 chars, valid email, phone required (10-digit Indian mobile
  starting with 6–9, optional `+91`), city required (2–50 letters/spaces),
  `enquiry_type` one of the dropdown options, `position` required when
  `enquiry_type` is `Career`, query 5–2000 chars. Body must be JSON with
  `Content-Type: application/json`.

**SMTP auth failed** (log: `SMTP login failed for ...`, code 535)
- Wrong username/password. Use the **full email address** as username.
- With 2-factor on, Zoho/Gmail need an **App Password**, not the normal one.
- Zoho: wrong data-centre host (`.com` vs `.in`, `smtppro` vs `smtp`), see 3.1.
- Zoho: check *Settings → Mail Accounts → IMAP/POP/SMTP access* is enabled.

**Timeout / blocked port** (log: `timed out`, `Network is unreachable`, `Connection refused`)
- On **Render free**, SMTP is blocked → use `EMAIL_PROVIDER=brevo`.
- Wrong port/security pair: 465 ↔ `ssl`, 587 ↔ `starttls`.
- Lightsail blocks port 25 only; 465/587 are fine.
- On a slow free instance the first request can take ~50 s (cold start); this
  is normal.

**Mail lands in spam**
- Send **from** a mailbox on your own domain (`info@bipaints.com`), not Gmail.
- Add **SPF, DKIM and DMARC** DNS records for bipaints.com (Zoho:
  *Admin Console → Domains → Email Configuration*; Brevo: *Domains*).
- Mark the first emails as **Not spam** in the inbox.
- Keep the subject plain, without ALL CAPS or many "!!!".

**Other**
- App won't start, log says `EMAIL_PROVIDER=smtp needs these environment
  variables: ...` → fill in the listed variables.
- Frontend console: `VITE_API_URL is not set` → add it to `.env.local`
  (local) or Netlify and rebuild.
- `429 Too many requests` → the rate limit works; wait 10 minutes.
