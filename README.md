<div align="center">

# FastNextJS

**Production-ready full-stack TypeScript SaaS starter — Bun, Express 5, React 19, TanStack Router & Query, Argon2id auth, SQLite sessions, RBAC & Stripe plans, OpenAPI/Swagger, and Docker.**

[![CI](https://github.com/Aderajew-Aysheshim/fast-nextjs/actions/workflows/ci.yml/badge.svg)](https://github.com/Aderajew-Aysheshim/fast-nextjs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-Runtime-000000?logo=bun&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)

</div>

> Clone-and-ship SaaS foundation: end-to-end shared types, real session authentication, security hardening, a working subscription/plan system, an example paid feature (Pro Notes), and a one-command installer.

<!-- polish -->

---

## Project Snapshot

| Area | Status | Details |
| --- | --- | --- |
| ✅ Code | Ready | Full-stack TypeScript monorepo (`backend/`, `frontend/`, `shared/`) |
| ✅ Commits | Active | Conventional commits + clean history on `main` |
| ✅ Code Review | PR-based | PR template/checklist + CI gates before merge |
| ✅ Security | Hardened | Argon2id auth, HttpOnly sessions, CSRF, rate limits, RBAC, webhook verification |
| ✅ Tests | Passing | Backend tests + typecheck/lint/build/docs/scaffold checks |
| ✅ Deploy | Ready | Docker Compose + Nginx + persistent SQLite volume + Render blueprint |

---

## Features

- **One-command scaffolder (`create-fast-nextjs`)**: clones the template, resets git history, names `package.json`, creates `backend/.env` from `.env.example`, and **installs dependencies automatically**.
- **Real authentication (built in-house — no `better-auth` lock-in)**:
  - Passwords hashed with **Argon2id** (`Bun.password`, m=19 MiB, t=2) with a Node `scrypt` fallback and constant-time dummy verification against user enumeration.
  - Persistent **SQLite sessions** storing only SHA-256 token hashes, **HttpOnly** host-only cookies (`__Host-fn_session` when `COOKIE_SECURE=true`), sliding expiry, remember-me TTL, multi-session management, logout-all, and session revocation on password reset.
  - Bearer tokens also returned on login/register for CLI/API/Swagger clients.
  - Email verification and password reset flows with single-use, expiring, hashed tokens (Resend delivery, or console/dev-token mode locally).
  - **RBAC (`user` / `admin`) and plans (`free` / `pro`)** with `requireAuth`, `requireRole("admin")`, and `requirePlan("pro")` middleware and an admin user-management API.
- **Security hardening out of the box**: Helmet headers, strict credentialed CORS (rejects `*`), Origin + `X-Requested-With` CSRF protection on cookie-authenticated writes, IP-keyed rate limiters (API, auth, login, password reset) with proxy-aware IP resolution, and Zod validation with clean field errors.
- **Stripe Billing ready**: Checkout session creation, Customer Portal, `GET /api/billing/config`, and a raw-body HMAC-SHA256 verified webhook (`/api/billing/webhook`, 300s timestamp tolerance) handling `checkout.session.completed`, `customer.subscription.*`, and `invoice.payment_failed` to upgrade/downgrade plans automatically. Includes a local signed-webhook simulator so you can test upgrades **without Stripe keys**.
- **Monetized example module — Pro Notes**:
  - Free users get `FREE_NOTE_LIMIT` (default **3**) notes enforced inside a `BEGIN IMMEDIATE` SQLite transaction (race-safe quota checks).
  - Pro users (and admins) get unlimited notes and a CSV export endpoint (`GET /api/notes/export`) gated by `requirePlan("pro")`, with CSV formula-injection escaping.
  - React workspace at `/notes` with usage meter, upgrade CTA, Stripe Checkout redirect, local-test upgrade card, and CSV download.
- **SQLite persistence everywhere**: Users, sessions, verification/reset tokens, audit events, billing customer IDs, and app tables live in `bun:sqlite` (`DATABASE_PATH`, default `./data/fastnextjs.sqlite`) with automatic schema migrations. The demo `students` module uses an in-memory store and is ready to replace.
- **OpenAPI 3 + Swagger UI** at `/docs` (and `/openapi.json`, `/docs-assets/*`) with cookie and Bearer auth.
- **Frontend**: React 19, Vite, TanStack Router (type-safe routes, search params), TanStack Query, Auth context, protected account/security pages, admin panel, Pro Notes page, responsive dark-mode-ready UI.
- **Docker + CI**: Non-root Bun container with healthcheck and persistent volume, Nginx SPA container with reverse proxy and security headers, GitHub Actions CI running backend tests/typecheck and frontend lint/build on every push and PR.

---

## Deploy (free)

**Name:** `fast-nextjs` (Render)  
**One-click:** https://render.com/deploy?repo=https://github.com/Aderajew-Aysheshim/fast-nextjs

- Uses root `Dockerfile` (builds frontend + serves via Bun backend).
- `render.yaml` is preconfigured (`healthCheckPath: /health`, `COOKIE_SECURE=true`, `TRUST_PROXY=1`).
- After deploy, set `APP_URL` and `CORS_ORIGIN` to your Render URL (e.g. `https://fast-nextjs.onrender.com`).
- Free tier note: SQLite data resets on redeploy/spin-down; use a paid disk for persistence.

---

## Install and run

### Prerequisites

- [Bun](https://bun.sh) 1.3+ (backend runtime and tests)
- Node.js 22+ and npm (frontend Vite build; Node 20+ can run the CLI scaffolder)
- Git

### Option A — One-command installer (recommended)

Dependencies are installed **by default** and `backend/.env` is created for you.

```bash
# With bunx (fastest)
bunx github:Aderajew-Aysheshim/fast-nextjs my-saas
cd my-saas
bun run dev
```

Or with `npx` (Node 20+; clones via git and then runs `bun install` / `npm install`):

```bash
npx github:Aderajew-Aysheshim/fast-nextjs my-saas
cd my-saas
bun run dev
```

> `npx github:Aderajew-Aysheshim/fast-nextjs` runs straight from the GitHub repository — no npm registry publish is required. If you publish the root package to npm (`npm publish` — package name `create-fast-nextjs`), you can also run `npx create-fast-nextjs my-saas`.

Useful flags:

| Flag | Effect |
| --- | --- |
| `--no-install` | Skip dependency installation (install only `.env` and files) |
| `--install` | Explicitly enable install (already the default) |
| `--frontend-pm bun` | Install frontend dependencies with Bun instead of npm |
| `--ref <branch-or-tag>` | Scaffold from a specific branch or tag (default `main`) |
| `--repo <git-url>` | Scaffold from your own fork or mirror URL |

### Option B — Manual git clone

```bash
git clone https://github.com/Aderajew-Aysheshim/fast-nextjs.git my-saas
cd my-saas

cd backend && cp .env.example .env && bun install && cd ..
cd frontend && npm install && cd ..
```

On Windows PowerShell use `Copy-Item .env.example .env` instead of `cp`.

### Start developing

From the project root (after installing dependencies):

```bash
bun run dev
```

Or in two terminals:

```bash
# Terminal 1 — API on http://localhost:3000 (watch mode)
cd backend
bun run dev

# Terminal 2 — Web app on http://localhost:5173
cd frontend
npm run dev
```

Open:

| URL | What it is |
| --- | --- |
| `http://localhost:5173` | React web app (Vite proxies `/api` and `/health` to `:3000`) |
| `http://localhost:5173/notes` | Pro Notes monetization demo |
| `http://localhost:5173/account` | Profile, password change, active sessions |
| `http://localhost:5173/admin` | Admin user management (requires `admin` role) |
| `http://localhost:3000/docs` | Interactive Swagger UI (OpenAPI) |

### Local demo account (development only)

- Email: `admin@fastnextjs.dev`
- Password: `Admin12345!`

The demo admin is seeded only outside production. In production, set `ADMIN_EMAILS` and register with that email.

| `http://localhost:3000/health` | Health check JSON |

### Option C — Docker Compose

```bash
docker compose up --build
```

- Frontend + Nginx reverse proxy: `http://localhost:8080`
- Backend API directly: `http://localhost:3000` (Swagger at `http://localhost:8080/docs`)
- SQLite data persists in the named volume **`backend-data`** mounted at `/app/data`. Removing containers (`docker compose down`) does **not** delete your database; `docker compose down -v` does.
- Compose defaults `COOKIE_SECURE=false` so cookies work over plain `http://localhost:8080`. **Behind real HTTPS**, set `COOKIE_SECURE=true` and `APP_URL=https://yourdomain.com` in your environment. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

---

## Try the paid tier in 60 seconds (no Stripe account needed)

1. Open `http://localhost:5173/notes`, create a free account (or sign in), and create **3 notes**.
2. The 4th note is blocked by the free quota (`403`), and CSV export requires Pro.
3. Click **Upgrade to Pro**. Because Stripe keys are not configured locally, the app shows a local test command. Run it from the project root (in a new terminal):

   ```bash
   node scripts/simulate-stripe-event.mjs --email "you@example.com"
   ```

   Replace `you@example.com` with your account's email (or paste the command shown in the local card, which uses `\"<your-email>\"` so your shell never interprets shell metacharacters). The simulator reads `backend/.env` and sends a deterministic `subscription` ID for cancellation events.
4. Click **Refresh plan** on the page. Your plan is now **Pro** (the backend verified a real HMAC-SHA256 signed webhook). Create unlimited notes and click **Export CSV (Pro)**.

To simulate a cancellation / downgrade:

```bash
node scripts/simulate-stripe-event.mjs --email "you@example.com" --type customer.subscription.deleted
```

Downgrading does not delete existing notes, but blocks creating new ones while you are over the free limit until you free up slots.

### Admin accounts

- **Local development**: demo admin `admin@fastnextjs.dev` / `Admin12345!` is seeded automatically (never when `NODE_ENV=production`).
- **Production**: set `ADMIN_EMAILS=you@yourdomain.com` (comma-separated). Any account registered with that email receives the `admin` role. Existing users registered before setting it are not retroactively promoted — update their role in the admin panel or SQLite.

---

## Connecting real Stripe (test or live mode)

1. In the Stripe Dashboard, create a **Product** with a recurring **Price** (e.g. `$19/month`). Copy its `price_...` ID into `STRIPE_PRO_PRICE_ID`.
2. Set `STRIPE_SECRET_KEY` (`sk_test_...` or `sk_live_...`) and `STRIPE_PRO_PRICE_LABEL` (e.g. `$19/month`).
3. Add a webhook endpoint pointing to `https://api.yourdomain.com/api/billing/webhook` subscribed to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.payment_failed`
4. Copy the webhook's signing secret (`whsec_...`) into `STRIPE_WEBHOOK_SECRET`.

Once `STRIPE_SECRET_KEY` and `STRIPE_PRO_PRICE_ID` are set, clicking **Upgrade to Pro** creates a real Stripe Checkout session and redirects the browser to Stripe. After checkout, Stripe redirects to `/notes?upgraded=1` and the signed webhook upgrades the user's plan in SQLite.

Full walkthrough, business models (SaaS, paid Pro distribution, Polar.sh/Lemon Squeezy, sponsorships): [docs/MONETIZATION.md](docs/MONETIZATION.md).

---

## Documentation

| Guide | Contents |
| --- | --- |
| [docs/QUICKSTART.md](docs/QUICKSTART.md) | Step-by-step install, first account, API testing with curl, troubleshooting |
| [docs/TUTORIAL_ADD_FEATURE.md](docs/TUTORIAL_ADD_FEATURE.md) | Build a complete new full-stack feature (types -> Zod -> service -> routes -> OpenAPI -> hooks -> page -> tests) |
| [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) | Docker Compose, HTTPS reverse proxy, SQLite persistence/backups, VPS and PaaS notes |
| [docs/SECURITY_AND_AUTH.md](docs/SECURITY_AND_AUTH.md) | Auth architecture, cookies, CSRF, rate limits, RBAC/plans, production checklist, all env vars |
| [docs/MONETIZATION.md](docs/MONETIZATION.md) | Stripe setup, pricing models, selling a Pro tier, sponsorships |
| [docs/CONTRIBUTING_TO_LINUX_AND_OSS.md](docs/CONTRIBUTING_TO_LINUX_AND_OSS.md) | Contributing to external OSS projects and the Linux kernel (mailing lists vs GitHub PRs) |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Repo workflow, conventions, checks |
| [SECURITY.md](SECURITY.md) | Private vulnerability reporting policy |

---

## API overview

Interactive schemas and try-it-out: **`/docs`** (or download `openapi.json`).

Authentication options:
- **Browser**: automatic HttpOnly session cookie (handled for you by `frontend/src/lib/api.ts`).
- **API / Swagger**: call `POST /api/auth/login` -> copy `data.token` from the JSON response -> click **Authorize** in Swagger UI and paste the token under `bearerAuth` (no `Bearer ` prefix needed in the Swagger dialog).

### Core endpoints

| Method & Path | Auth | Description |
| --- | --- | --- |
| `GET /health` | Public | Health status and uptime |
| `POST /api/auth/register` | Public | Create account, set session cookie, return `token` |
| `POST /api/auth/login` | Public | Sign in (`rememberMe` optional) |
| `POST /api/auth/logout` | Session | Revoke current session |
| `POST /api/auth/logout-all` | Required | Revoke all sessions for the user |
| `GET /api/auth/me` | Required | Current user, plan, role, and session info |
| `PATCH /api/auth/me` | Required | Update profile (name, email) |
| `POST /api/auth/change-password` | Required | Change password and rotate session |
| `GET /api/auth/sessions` | Required | List active sessions for current user |
| `DELETE /api/auth/sessions/:sessionId` | Required | Revoke one session |
| `POST /api/auth/forgot-password` / `reset-password` | Public | Password reset flow (no account enumeration) |
| `POST /api/auth/verify-email` / `request-email-verification` | Public / Required | Email verification flow |
| `GET /api/admin/users` | Admin | List users (`requireRole("admin")`) |
| `PATCH /api/admin/users/:userId` | Admin | Update a user's role or plan |
| `GET /api/billing/config` | Public | Billing configured flag, price label, free note limit |
| `POST /api/billing/checkout` | Required | Create Stripe Checkout session (or local test-mode message) |
| `POST /api/billing/portal` | Required | Create Stripe Customer Portal session |
| `POST /api/billing/webhook` | Stripe HMAC | Stripe webhook receiver (raw body signature verified) |
| `GET /api/notes` | Required | List own notes + usage/quota (`used`, `limit`, `canCreate`, `canExport`) |
| `POST /api/notes` | Required | Create a note (`400` invalid, `403` over free limit) |
| `DELETE /api/notes/:id` | Required | Delete own note (`404` if not found or owned by someone else) |
| `GET /api/notes/export` | Pro (`requirePlan("pro")`) | Download all your notes as a CSV file |
| `GET /api/students` / `GET /api/students/:id` | Public | Demo Students CRUD (read-only public) |
| `POST` / `PATCH` / `PUT` / `DELETE` `/api/students` | Required | Demo Students writes (`requireAuth`, in-memory store) |

Response envelope (consistent everywhere):

```json
{ "success": true, "data": {} }
```

```json
{ "success": false, "message": "Validation failed", "errors": [{ "field": "title", "message": "Required" }] }
```

### Calling protected endpoints with cookies (curl)

Cookie-authenticated `POST`/`PATCH`/`PUT`/`DELETE` requests to `/api/*` must pass CSRF checks (Origin in `CORS_ORIGIN` or custom header `X-Requested-With: XMLHttpRequest`). Bearer tokens do not require CSRF headers:

```bash
# Login and save the HttpOnly cookie jar
curl -c cookies.txt -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:5173" \
  -d '{"email":"you@example.com","password":"YourPassword123!"}'

# Authenticated write using cookies (include Origin or X-Requested-With)
curl -b cookies.txt -X POST http://localhost:3000/api/notes \
  -H "Content-Type: application/json" \
  -H "Origin: http://localhost:5173" \
  -d '{"title":"First note","content":"Persisted in SQLite"}'
```

---

## Environment variables

`scripts/create-app.mjs` copies `backend/.env.example` to `backend/.env` automatically. Bun loads `backend/.env` automatically when running in `backend/`. Copy `frontend/.env.example` to `frontend/.env` only if overriding frontend defaults.

Key backend variables (full table in [docs/SECURITY_AND_AUTH.md](docs/SECURITY_AND_AUTH.md)):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | API HTTP port |
| `NODE_ENV` | `development` | `development`, `test`, or `production` |
| `DATABASE_PATH` | `./data/fastnextjs.sqlite` | SQLite file path (`:memory:` in tests) |
| `APP_URL` | `http://localhost:5173` | Public frontend URL used for email links & Stripe redirects |
| `CORS_ORIGIN` | localhost defaults outside prod; required in prod | Comma-separated allowed origins (also CSRF allowlist; `*` ignored) |
| `COOKIE_SECURE` | `false` dev / `true` prod | Require HTTPS cookies (set `false` for local HTTP Docker) |
| `SESSION_COOKIE_NAME` | `fn_session` (or `__Host-fn_session` when secure) | Cookie name override |
| `SESSION_TTL_HOURS` | `168` | Session lifetime (sliding) |
| `TRUST_PROXY` | `0` | Number of trusted proxy hops (`1` behind Nginx/Compose) |
| `ADMIN_EMAILS` | empty | Emails granted `admin` role on registration |
| `SEED_DEMO_ADMIN` | `true` in dev | Dev demo admin seeding (ignored in production) |
| `RESEND_API_KEY` / `EMAIL_FROM` | empty (required in prod) | Transactional email via Resend (console logs outside prod when unset; `503` in prod) |
| `ENABLE_DOCS` | `true` | Serve `/docs` and `/openapi.json` |
| `STRIPE_SECRET_KEY` | empty | Stripe secret key |
| `STRIPE_PRO_PRICE_ID` | empty | Recurring price ID for Pro plan |
| `STRIPE_PRO_PRICE_LABEL` | `$19/month` | Display label for Pro plan |
| `STRIPE_WEBHOOK_SECRET` | empty (local dev fallback secret outside prod unless `ALLOW_DEV_WEBHOOK_SECRET=false`) | HMAC signing secret for Stripe webhooks (events deduplicated and ordered) |
| `FREE_NOTE_LIMIT` | `3` | Free-tier note cap |

Frontend:

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_API_URL` | `""` (same-origin / Vite proxy) | API base URL when frontend and API are on different domains |

---

## Project structure

```text
fast-nextjs/
├── backend/
│   ├── src/
│   │   ├── auth/                 # config, password hashing, tokens, cookies, sqlite store, service, routes, middleware, mailer, audit
│   │   ├── middlewares/          # rate-limit, security (Helmet, CORS), validate, error-handler, request-logger
│   │   ├── modules/
│   │   │   ├── students/         # example CRUD module (in-memory)
│   │   │   ├── billing/          # Stripe config, fetch-based client, HMAC verification, webhooks, service, routes
│   │   │   └── notes/            # monetized feature module: free quota + Pro CSV export (SQLite)
│   │   ├── utils/                # http-error, swagger UI setup
│   │   ├── app.ts                # Express app assembly & middleware order
│   │   ├── server.ts             # listen + graceful shutdown + DB bootstrap
│   │   └── openapi.ts            # OpenAPI 3 document
│   ├── tests/                    # bun:test integration tests (auth, security, billing, notes, migration, students, docs)
│   └── .env.example
├── frontend/
│   └── src/
│       ├── components/           # Layout, AuthProvider
│       ├── features/             # auth, students, notes, health (api.ts + hooks.ts)
│       ├── lib/                  # api client (cookies + X-Requested-With + bearer), errors, redirects
│       ├── routes/               # route-only files + <feature>/<Name>Page.tsx pages
│       └── router.tsx            # TanStack Router registration
├── shared/types/                 # Types shared verbatim by backend & frontend
├── scripts/
│   ├── create-app.mjs            # CLI scaffolder with auto-install
│   ├── simulate-stripe-event.mjs # Signed local Stripe webhook sender
│   └── dev.ts                    # Concurrent root dev runner
├── docker-compose.yml
├── .github/workflows/ci.yml
└── docs/
```

---

## Scripts and checks

### Root

| Command | Action |
| --- | --- |
| `bun run dev` | Run backend (`:3000`) and frontend (`:5173`) together |
| `bun run dev:backend` / `dev:frontend` | Run one side |
| `bun run typecheck` | Backend `tsc --noEmit` + frontend `tsc --noEmit` |
| `bun run test` | Backend integration tests (`cd backend && bun test`) |
| `bun run lint` | Frontend ESLint |
| `bun run build` | Frontend production build (`tsc -b && vite build`) |
| `bun run test:scaffold` | Tests the CLI scaffolder (`create-app.mjs`) into a temporary directory (uses Node + git, no package installs) |
| `bun run check:docs` | Verifies relative Markdown file links in `README.md`, root docs, and `docs/*.md` |

### Backend / Frontend

| Folder | Commands |
| --- | --- |
| `backend/` | `bun run dev`, `bun run start`, `bun run typecheck`, `bun test` |
| `frontend/` | `npm run dev`, `npm run build`, `npm run preview`, `npm run lint`, `npm run typecheck` |

Before opening a PR, run `bun run typecheck && bun run test && bun run lint && bun run build`.

---

## Contributing and Security

- Contributing guide: [CONTRIBUTING.md](CONTRIBUTING.md) — including how to contribute to **other open-source projects and the Linux kernel** ([docs/CONTRIBUTING_TO_LINUX_AND_OSS.md](docs/CONTRIBUTING_TO_LINUX_AND_OSS.md)).
- Security policy and private reporting: [SECURITY.md](SECURITY.md).

## License

MIT License. See [LICENSE](LICENSE). You are free to build and sell commercial SaaS products with this starter.

Copyright (c) 2026 [Aderajew Aysheshim](https://github.com/Aderajew-Aysheshim).
