# Deployment Guide

FastNextJS ships with two containers (`backend` on Bun + Express 5, `frontend` on Nginx serving the React build and reverse-proxying API traffic) and a `docker-compose.yml` configured for a single server.

## Architecture for production

**Recommended topology (single domain, reverse proxy):**

```text
Internet (HTTPS)
   |
   v
Caddy or Nginx (TLS termination, port 443)
   |
   +--> http://127.0.0.1:8080 (frontend container: static React + proxies /api, /docs, /health)
```

Why serve frontend and API under the **same origin** (`https://app.example.com` for pages and `https://app.example.com/api/...` for the API)?

1. Session cookies are `SameSite=Lax`. Cross-site XHR (e.g. `app.example.com` calling `api.otherdomain.com`) will **not** receive `Lax` cookies in modern browsers.
2. CSRF protection relies on exact `Origin` allowlisting and `X-Requested-With` headers, which is simplest and strongest when the browser talks to its own origin.
3. `APP_URL` is used in password-reset, email-verification, and Stripe redirect URLs — one canonical public URL avoids confusion.

If you must host frontend and API on different subdomains of the same site (e.g. `app.example.com` and `api.example.com`), they are same-site (eTLD+1) so `SameSite=Lax` still works, provided you set `VITE_API_URL=https://api.example.com` at **frontend build time** and `CORS_ORIGIN=https://app.example.com` on the backend.

---

## Option 1: Docker Compose on a VPS

### 1. Server prerequisites

- A Linux VPS (Ubuntu 24.04+ recommended) with Docker Engine and the Compose plugin installed.
- A domain pointing its DNS `A` record to your VPS IP.
- Open ports `80` and `443` in your firewall (do not expose ports `3000` or `8080` publicly once behind a reverse proxy — bind them to localhost).

### 2. Clone and configure

```bash
git clone https://github.com/Aderajew-Aysheshim/fast-nextjs.git
cd fast-nextjs
```

Create a `.env` file in the **repository root** (Docker Compose reads root `.env` for variable substitution in `docker-compose.yml`):

```dotenv
APP_URL=https://app.example.com
CORS_ORIGIN=https://app.example.com
COOKIE_SECURE=true
ADMIN_EMAILS=you@example.com
ENABLE_DOCS=true

# Stripe (leave blank until configured)
STRIPE_SECRET_KEY=
STRIPE_PRO_PRICE_ID=
STRIPE_PRO_PRICE_LABEL=$19/month
STRIPE_WEBHOOK_SECRET=

# Resend transactional email (leave blank to log links to container logs — replace for real users)
RESEND_API_KEY=
EMAIL_FROM="FastNextJS <noreply@yourdomain.com>"
```

Also bind the published container ports to loopback so only your host reverse proxy can reach them. Edit `docker-compose.yml` ports (or use a `docker-compose.override.yml`):

```yaml
services:
  backend:
    ports:
      - "127.0.0.1:3000:3000"
  frontend:
    ports:
      - "127.0.0.1:8080:80"
```

Notes on `EMAIL_FROM` and `.env` for Compose:
- Docker Compose loads `.env` from the repository root and substitutes `${EMAIL_FROM:-}` into container env. Double quotes around values in `.env` are stripped by Compose, so `EMAIL_FROM="FastNextJS <noreply@yourdomain.com>"` arrives cleanly as `FastNextJS <noreply@yourdomain.com>`.
- `EMAIL_FROM` must be a verified sender address/domain in Resend. The default `FastNextJS <onboarding@resend.dev>` is only suitable for testing (Resend restricts `onboarding@resend.dev` delivery). If `RESEND_API_KEY` is left empty, emails are printed to container logs instead (`docker compose logs -f backend`).

### 3. Build and start

```bash
docker compose build
docker compose up -d
docker compose ps
```

Check:
- `curl http://127.0.0.1:3000/health` -> `{"success":true,"data":{"status":"ok",...}}`
- Backend runs as non-root user `bun`, with SQLite at `/app/data/fastnextjs.sqlite` inside named volume `backend-data`.
- Demo admin is **never** seeded when `NODE_ENV=production`. Register at your domain using an email listed in `ADMIN_EMAILS` to get an `admin` account.

### 4. Put Caddy (easiest HTTPS) or Nginx in front

**Caddy** (automatic Let's Encrypt certificates) — `/etc/caddy/Caddyfile`:

```caddy
app.example.com {
    encode gzip
    reverse_proxy 127.0.0.1:8080
}
```

Run `systemctl reload caddy`. Caddy obtains and renews TLS certificates automatically.

**Nginx on the host** (`/etc/nginx/sites-available/app`):

```nginx
server {
    listen 80;
    server_name app.example.com;

    client_max_body_size 2m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

Enable with `ln -s /etc/nginx/sites-available/app /etc/nginx/sites-enabled/app`, test with `nginx -t`, reload Nginx, and run `certbot --nginx -d app.example.com` for HTTPS.

With `TRUST_PROXY: "1"` in `docker-compose.yml`, Express and rate limiters trust the single proxy hop's `X-Forwarded-For` so per-IP rate limits apply to real client IPs rather than the Docker bridge IP. Do not set `TRUST_PROXY` higher than the actual number of proxies in front of Express, otherwise clients can spoof rate-limit keys.

### 5. Stripe webhooks in production

- Endpoint URL in Stripe Dashboard: `https://app.example.com/api/billing/webhook` (or directly `https://api.yourdomain.com/api/billing/webhook` if API is on its own subdomain).
- Events to subscribe: `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `invoice.payment_failed`.
- Set `STRIPE_WEBHOOK_SECRET=whsec_...` and restart the backend container (`docker compose up -d backend`).
- Production never falls back to the local simulator secret. If `STRIPE_WEBHOOK_SECRET` is empty in production, webhook verification rejects requests with `400`.
- Do not put a body-rewriting proxy or cache in front of `/api/billing/webhook`: Stripe HMAC requires the **exact raw request bytes**, which Express receives via `express.raw`.

---

## SQLite persistence, migrations, and backups

### Where data lives

| Data | Storage | Lifetime |
| --- | --- | --- |
| Users, roles, plans, password hashes, `stripe_customer_id` | SQLite (`users` table) | Persistent |
| Sessions (hashed tokens) and single-use auth tokens | SQLite (`sessions`, `auth_tokens`) | Persistent; expired rows cleaned hourly |
| Billing customer IDs and plan state | SQLite (`users` columns `plan`, `stripe_customer_id`) | Persistent |
| Notes (Pro Notes module) | SQLite (`notes` table) | Persistent |
| Demo `students` module | Process memory | **Resets on restart** (demo data only) |
| Rate-limit counters | Process memory | Resets on restart; per-instance |

### Migrations

`migrateDbSchema()` runs automatically when the database is opened at startup. It uses `CREATE TABLE IF NOT EXISTS` and `ALTER TABLE ... ADD COLUMN` via a column-existence check (`ensureColumn`), so restarting against an existing database is safe and idempotent. Feature modules (like `notes`) create their tables lazily on first query.

Before deploying schema changes to a live volume, take a backup.

### Backups

Because SQLite runs in WAL mode, use SQLite's online backup API rather than copying the raw `.sqlite` file mid-write:

```bash
# Using a throwaway Bun container sharing the volume (or bun inside the running backend container):
docker compose exec backend bun -e '
  const { Database } = require("bun:sqlite");
  const src = new Database("/app/data/fastnextjs.sqlite");
  const dest = new Database("/app/data/backup.sqlite");
  src.exec("PRAGMA wal_checkpoint(TRUNCATE);");
  dest.exec("VACUUM INTO \"/app/data/backup-" + Date.now() + ".sqlite\";");
  console.log("Backup complete");
'
```

Then copy the backup file out of the volume to off-server storage (S3, Backblaze, etc.). Schedule it with cron. Test restores periodically.

### Backups / volume reset notes

- `docker compose down` keeps `backend-data`.
- `docker compose down -v` **deletes** `backend-data` and all users/notes. Never pass `-v` on a production box unless you intend to wipe data.
- Moving to a new host: copy a consistent SQLite backup file to the new volume path and start the stack.

### Horizontal scaling limits

- A SQLite file on a local volume supports **one writer process** comfortably, and one container instance is the recommended deployment for this starter.
- Do **not** scale `backend` to 2+ replicas pointing at separate local SQLite files (each replica would have different users/sessions!). For multi-instance deployments, either:
  - Move sessions/users to PostgreSQL (or use [LiteFS](https://fly.io/docs/litefs/) / [Litestream](https://litestream.io/) for replication), and
  - Replace the in-memory rate limiter (`backend/src/middlewares/rate-limit.ts`) with a shared store such as Redis.

---

## Environment variable checklist for production

| Variable | Recommended value | Why |
| --- | --- | --- |
| `NODE_ENV` | `production` | Disables demo admin seeding and dev token exposure; enables secure cookie default |
| `COOKIE_SECURE` | `true` | Marks session cookies `Secure` (HTTPS only), enables `__Host-fn_session` cookie name and HSTS |
| `TRUST_PROXY` | `1` (or exact hop count) | Real client IPs in rate limiting behind Nginx/Caddy |
| `APP_URL` | `https://app.example.com` | Correct email verification/reset links and Stripe Checkout return URLs |
| `CORS_ORIGIN` | `https://app.example.com` | Exact allowed origin for CORS and CSRF Origin check (never `*`) |
| `DATABASE_PATH` | `/app/data/fastnextjs.sqlite` (container default) | Persists SQLite on the mounted volume |
| `ADMIN_EMAILS` | Your admin email(s) | Grants `admin` role on registration |
| `SEED_DEMO_ADMIN` | unset (ignored in production) | Demo admin only exists outside production |
| `RESEND_API_KEY` / `EMAIL_FROM` | Resend key + verified domain sender | Delivers real verification/reset emails |
| `ENABLE_DOCS` | `false` (optional) | Disable public Swagger UI if you do not want public API docs |
| `STRIPE_SECRET_KEY` / `STRIPE_PRO_PRICE_ID` / `STRIPE_WEBHOOK_SECRET` | Live Stripe values | Enable real Checkout + webhooks |

Note on cookie name and Swagger: when `COOKIE_SECURE=true` and `SESSION_COOKIE_NAME` is unset, the cookie name becomes `__Host-fn_session` (the browser treats it identically; the OpenAPI `cookieAuth` metadata label mentions `fn_session` for simplicity). You can also set `SESSION_COOKIE_NAME=fn_session` explicitly if you prefer.

---

## Platform-as-a-Service notes (Railway, Render, Fly.io)

Any platform that can run a Dockerfile and mount a persistent volume works:

- **Dockerfile**: use `backend/Dockerfile` with the repository root as build context (it copies `shared/` and `backend/`).
- **Persistent volume**: mount at `/app/data` and set `DATABASE_PATH=/app/data/fastnextjs.sqlite` (already the image default).
- **Port**: the app reads `process.env.PORT` (`PORT=3000` default). Many PaaS platforms inject `PORT` dynamically — the server honors it automatically. Set the platform's health check path to `/health`.
- **HTTPS**: these platforms terminate TLS at their edge proxy -> keep `TRUST_PROXY=1` (or the documented hop count), `COOKIE_SECURE=true`, and set `APP_URL` and `CORS_ORIGIN` to your public `https://...` URL.
- **Frontend**: build the React app and serve behind your edge proxy routing `/api`, `/health`, `/docs`, `/openapi.json`, and `/docs-assets` to the backend service (same-origin routing avoids cross-site cookie issues). Alternatively build with `VITE_API_URL=https://<api-host>` and allow the frontend origin in `CORS_ORIGIN`.

See [SECURITY_AND_AUTH.md](SECURITY_AND_AUTH.md) for the full security checklist before going live.
