# Security and Authentication Reference

FastNextJS implements authentication, sessions, CSRF, rate limiting, RBAC, plan gating, and Stripe webhook verification directly in the codebase (`backend/src/auth/` and `backend/src/modules/billing/`). There is no external auth SaaS or `better-auth` dependency to lock you in.

---

## 1. Password storage

Source: `backend/src/auth/password.ts`

- **Algorithm**: **Argon2id** via `Bun.password.hash` with parameters `memoryCost: 19456` (19 MiB), `timeCost: 2`, `algorithm: "argon2id"`.
- **Fallback**: if executed outside Bun (`typeof Bun === "undefined"`), uses Node's `crypto.scrypt` (random 16-byte salt, 64-byte derived key) stored in `scrypt:<salt>:<hash>` format, verified with `crypto.timingSafeEqual`.
- **User enumeration defense**: login verifies against a cached dummy hash (`verifyDummyPassword`) when an email is not found so response timing does not reveal whether an account exists.
- **Password policy**: Zod `passwordField` enforces minimum length **10** and maximum **128** (`backend/src/auth/schema.ts`). Raise complexity rules there if your threat model requires it.
- Password hashes never appear in API responses — `toPublicUser` (`db.ts`) maps DB rows to `PublicUser` with an explicit field list.

---

## 2. Sessions and tokens

Source: `backend/src/auth/crypto.ts`, `cookies.ts`, `db.ts`, `service.ts`, `middleware.ts`

### Token format and storage

- Session tokens are 32 random bytes encoded as base64url (`randomBytes(32)`).
- The raw token is given to the client only; SQLite stores **SHA-256 hashes** (`hashToken`) in `sessions`. A database leak does not immediately hand attackers usable session cookies.
- Session rows carry expiry timestamps, creation timestamps, user agent metadata, and last-used tracking (`resolveSessionToken` refreshes expiry and re-issues the cookie when sliding renewal is due). Expired sessions and tokens are deleted hourly (`sessionCleanupIntervalMs` = 1 hour).

### Session cookie attributes

Built by `buildSessionCookie`:

| Attribute | Value |
| --- | --- |
| Name | `fn_session` by default, or `__Host-fn_session` when `COOKIE_SECURE=true` and `SESSION_COOKIE_NAME` is unset (override via `SESSION_COOKIE_NAME`) |
| `HttpOnly` | Always set — JavaScript cannot read the cookie |
| `SameSite` | `Lax` — blocks cross-site POST CSRF by default |
| `Path` | `/` (required for `__Host-` prefix; no `Domain` attribute, so cookie is host-only) |
| `Secure` | Set whenever `COOKIE_SECURE=true` (defaults to `true` in production, `false` in development/test) |
| `Max-Age` | Session lifetime (`SESSION_TTL_HOURS`, default `168` hours = 7 days; `REMEMBER_ME_TTL_DAYS`, default `30` days when `rememberMe` is selected) |

> The `__Host-` prefix requires browsers to enforce `Secure`, `Path=/`, and no `Domain` — all satisfied by `buildSessionCookie` when `COOKIE_SECURE=true`. Don't mix `SESSION_COOKIE_NAME=__Host-custom` with `COOKIE_SECURE=false`, since browsers reject `__Host-` cookies without `Secure`.

### Session lifecycle

- **Login / Register**: create a new session row and return `{ user, session, token }` plus `Set-Cookie`. The `token` field supports mobile/CLI/Swagger Bearer clients.
- **Auth extraction order** (`extractRequestToken`): `Authorization: Bearer <token>` header takes precedence over the session cookie (`req.authTokenSource` tracks `"bearer"` vs `"cookie"`). For that reason, Swagger/CLI Bearer requests do not accidentally rely on browser cookies.
- **Logout**: revokes the current session in SQLite and clears the cookie (`Max-Age=0`).
- **Logout all / Password reset**: revokes **all** sessions for the user. Completing a password reset invalidates every existing session and single-use tokens.
- **Password change** (authenticated user): verifies current password, updates hash, revokes other sessions, and rotates/returns a fresh session token.
- **Session management**: `GET /api/auth/sessions` lists your active sessions (`current: true` flag on current one); `DELETE /api/auth/sessions/:sessionId` revokes a specific session belonging to you.

### Single-use tokens (email verification & password reset)

- Stored in `auth_tokens` as SHA-256 hashes with expiration and a consumed timestamp.
- **Email verification**: 24-hour TTL (`24 * 60 * 60 * 1000` ms). Used tokens cannot be reused.
- **Password reset**: 30-minute TTL (`30 * 60 * 1000` ms). `POST /api/auth/forgot-password` returns the same generic success message whether or not the email exists, enforces a per-email cooldown of at most 3 reset requests per 15 minutes (in-memory), and applies the stricter IP rate limit (`PASSWORD_RESET_RATE_LIMIT_MAX`, default 10 per 15 min).
- **Dev token convenience**: in non-production with `EXPOSE_DEV_TOKENS=true` (default when not production), API responses include `devToken` so you can test flows without an email provider. This is **hard-disabled** in production (`isProduction ? false : ...`).

### Bearer tokens

The login/register `token` is an opaque session token (not a JWT). That is deliberate: revoking a session in SQLite immediately invalidates the Bearer token too, unlike self-contained JWTs that remain valid until expiry.

---

## 3. CSRF and CORS

Source: `backend/src/auth/middleware.ts` (`csrfProtection`), `backend/src/middlewares/security.ts` (`corsOptions`)

`/api/*` requests pass through `csrfProtection` **before** route handlers (except `/api/billing/webhook`, which is mounted before JSON parsing and CSRF because Stripe authenticates via HMAC).

Rules for `POST`, `PUT`, `PATCH`, `DELETE`:

1. **If `Origin` header is present**: it must exactly match one of `authConfig.trustedOrigins` (case-insensitive; comma-separated `CORS_ORIGIN`, trailing slashes stripped). Localhost dev origins are added **only outside production**, so production fails closed until `CORS_ORIGIN` is configured. Missing `Origin` check rejects `"null"` origins. Non-trusted origins get `403` — even with a Bearer token. Simple cross-site HTML form posts (which always send `Origin`) are blocked here.
2. **If the session cookie is present and no `Authorization` header is present**: requires header `X-Requested-With: XMLHttpRequest`. Cross-origin sites cannot send non-simple custom headers without triggering a preflight that strict CORS rejects.

The frontend API client (`frontend/src/lib/api.ts`) automatically sends `credentials: "include"` and `X-Requested-With: XMLHttpRequest` on requests.

### CORS policy

- `credentials: true`
- Reflects `Origin` **only** if in `trustedOrigins`. Wildcard `*` in `CORS_ORIGIN` is stripped and logs a warning (`CORS_ORIGIN='*' is ignored because credentialed cookies require explicit origins`).
- Allowed headers: `Content-Type`, `Authorization`, `X-Requested-With`.
- Exposed headers: `RateLimit-Limit`, `RateLimit-Remaining`, `RateLimit-Reset`, `Retry-After`.
- Methods: `GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS`; preflight max-age 600s.

---

## 4. Rate limiting and proxy trust

Source: `backend/src/middlewares/rate-limit.ts`, `backend/src/auth/crypto.ts` (`getClientIp`)

Fixed-window in-memory rate limiters keyed by **client IP** (`createHash` SHA-256 fingerprint — raw IPs are not stored in limiter state):

| Limiter | Window | Default max | Env override | Notes |
| --- | --- | --- | --- | --- |
| Global `/api` | 60s | 300 | `API_RATE_LIMIT_MAX` | Applied to all `/api` routes |
| Sensitive auth endpoints | 15 min | 60 | `AUTH_RATE_LIMIT_MAX` | Applied only to `/register`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`; authenticated `me`/sessions/logout do not consume it |
| Login | 10 min | 10 | `LOGIN_RATE_LIMIT_MAX` | `skipSuccessfulRequests: true` — failed logins count, successful ones reset/decrement so real users aren't locked out |
| Password reset / forgot password | 15 min | 10 | `PASSWORD_RESET_RATE_LIMIT_MAX` | Protects email spamming |
| Stripe webhook | 60s | 100 | fixed | Dedicated limiter on `/api/billing/webhook` |

When a limit is exceeded the API returns `429` with `Retry-After` and `RateLimit-*` headers.

**Proxy trust (`TRUST_PROXY`)**:
- Defaults to `0` (socket IP only) so a direct client cannot spoof `X-Forwarded-For`.
- Set `TRUST_PROXY=1` when running behind one reverse proxy (Nginx, Caddy, Docker Compose frontend, Cloudflare + one proxy = count hops carefully).
- `getClientIp` walks `X-Forwarded-For` from the right using the exact `trustProxy` hop count and requires at least `trustProxy + 1` entries; otherwise it uses the socket IP (normalized for `::ffff:` IPv4-mapped addresses). Setting `TRUST_PROXY` too high lets attackers forge `X-Forwarded-For` and bypass per-IP limits.
- The rate limiter is per-process memory. In a multi-replica deployment, back it with Redis or another shared store.

---

## 5. Authorization: Roles and Plans

`PublicUser` has two independent axes:

- `role`: `"user" | "admin"` (`UserRole`)
- `plan`: `"free" | "pro"` (`PlanTier`)

Middleware (`backend/src/auth/middleware.ts`):

| Middleware | Behavior |
| --- | --- |
| `requireAuth` | Requires a valid session (`req.authUser` and `req.authSession`); otherwise `401` |
| `requireRole("admin")` | Requires authentication (`401` if anonymous) and `role === "admin"` (`403` otherwise) |
| `requirePlan("pro")` | Requires authentication (`401` if anonymous) and `plan` in list, **or** `role === "admin"` (`403` otherwise). Admins intentionally bypass plan paywalls for testing/support. |

Built-in admin protections:
- `PATCH /api/admin/users/:userId` is guarded by `requireRole("admin")` (mounted on `adminRouter` — check `backend/src/auth/routes.ts`).
- Admin updates are audit-logged (`admin.user_updated`).
- `ADMIN_EMAILS` grants `admin` role only **at registration time** for matching emails.
- `SEED_DEMO_ADMIN` only seeds `admin@fastnextjs.dev` outside production — never when `NODE_ENV === "production"`.

---

## 6. Stripe webhook verification

Source: `backend/src/modules/billing/stripe.ts`, `routes.ts`, `service.ts`

- Mounted in `app.ts` **before** `express.json()` with `express.raw({ type: "*/*", limit: "200kb" })` so signature verification runs on exact raw bytes.
- Reads `stripe-signature` header (`t=<timestamp>,v1=<hex signature>`).
- Rejects requests if the webhook secret is not configured (fails closed, HTTP `400`).
- Rejects timestamps older than **300 seconds** tolerance to prevent replay attacks.
- Computes `HMAC-SHA256(secret, "${t}.${rawBody}")` and compares with `timingSafeEqual`.
- Webhook handling deduplicates event IDs in `stripe_events` and applies plan changes in event timestamp order (`users.stripe_event_ts`, `users.stripe_subscription_id`), ignoring replays and stale events. `checkout.session.completed` upgrades only `mode="subscription"` with `payment_status` of `paid` or `no_payment_required`; customer-ID collisions are audited (`billing.customer_conflict`) rather than stealing another user's customer record. Plan changes emit `billing.plan_changed` (`via: "stripe_webhook"`).
- Local development fallback: when `STRIPE_WEBHOOK_SECRET` is unset, `NODE_ENV` is `development`/`test`, `STRIPE_SECRET_KEY` is unset, and `ALLOW_DEV_WEBHOOK_SECRET !== "false"`, `config.ts` uses `LOCAL_DEV_WEBHOOK_SECRET` (`whsec_fastnextjs_local_dev_secret`) so `scripts/simulate-stripe-event.mjs` can sign test events. In production there is **no** fallback secret.
- Email delivery is fail-closed in production: empty `RESEND_API_KEY` returns `503` and provider/network errors return `502` so reset/verification links are never printed to stdout.

---

## 7. Security headers and transport

Backend Helmet config (`backend/src/middlewares/security.ts`):
- `Content-Security-Policy` (`default-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`, `base-uri 'self'`, `form-action 'self'`; Swagger UI loads scripts/styles from `'self'`)
- `X-Content-Type-Options: nosniff`, `X-Frame-Options`/`frame-ancestors` clickjacking protection, `Referrer-Policy: strict-origin-when-cross-origin`
- `Strict-Transport-Security` (HSTS, `max-age=31536000; includeSubDomains`) enabled **when `COOKIE_SECURE=true`**
- `x-powered-by` disabled
- JSON body size limit `100kb` (webhook raw body `200kb`); HTTP `headersTimeout` 30s and `requestTimeout` 60s in `server.ts`

Frontend Nginx config (`frontend/nginx.conf`) adds `X-Content-Type-Options`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy`, and `Permissions-Policy` and disables `server_tokens`.

---

## 8. Audit logging

`backend/src/auth/audit.ts` emits structured JSON lines to stdout (`category: "security"`, `event`, `level`, `ts`) for security events:
- `auth.login_success`, `auth.login_failed`, `auth.register_success`, `auth.register_blocked`
- `auth.password_reset_requested`, `auth.password_reset_completed`, `auth.password_reset_invalid_token`
- `auth.password_changed`, `auth.change_password_failed`, `auth.email_verified`
- `admin.user_updated`
- `billing.plan_changed`, `billing.invoice_payment_failed`, `billing.user_not_found`

PII hygiene: IP addresses and emails are **hashed** (`ipHash`, `emailHash`, first 12 chars of SHA-256) rather than logged in plaintext in audit events. Ship container/stdout logs to your log aggregation service and alert on spikes in `level: "warn"` events.

---

## 9. Complete environment variable reference

Backend (`backend/.env.example` has defaults):

| Variable | Default | Description |
| --- | --- | --- |
| `PORT` | `3000` | HTTP listen port |
| `NODE_ENV` | `development` | `development` / `test` / `production` |
| `DATABASE_PATH` | `./data/fastnextjs.sqlite` | SQLite database file (use a persistent disk path in prod) |
| `APP_URL` | `http://localhost:5173` | Public web origin for email links and Stripe redirects |
| `CORS_ORIGIN` | localhost origins outside prod; required in prod | Comma-separated exact allowed origins (also CSRF allowlist) |
| `COOKIE_SECURE` | `true` if prod else `false` | Sets `Secure` on cookies, HSTS, and default `__Host-` cookie name |
| `SESSION_COOKIE_NAME` | `fn_session` or `__Host-fn_session` | Session cookie name override |
| `SESSION_TTL_HOURS` | `168` | Default session lifetime (hours) |
| `REMEMBER_ME_TTL_DAYS` | `30` | Remember-me session lifetime (days) |
| `TRUST_PROXY` | `0` | Trusted reverse-proxy hop count |
| `ADMIN_EMAILS` | empty | Comma-separated emails granted `admin` role at registration |
| `FIRST_USER_ADMIN` | `false` | Set `true` to make first registered user admin (use carefully) |
| `SEED_DEMO_ADMIN` | `true` in dev | Seed demo admin in non-production |
| `DEMO_ADMIN_EMAIL` | `admin@fastnextjs.dev` | Dev demo admin email |
| `DEMO_ADMIN_PASSWORD` | `Admin12345!` | Dev demo admin password (change in `.env` if sharing a dev DB) |
| `RESEND_API_KEY` | empty (required in production) | Resend API key (`re_...`). Empty outside prod -> emails print to server console; empty in prod -> HTTP `503` |
| `EMAIL_FROM` | `FastNextJS <onboarding@resend.dev>` | Sender address (must be verified in Resend for production) |
| `EXPOSE_DEV_TOKENS` | `true` outside prod | Return `devToken` in verification/reset responses (forced `false` in prod) |
| `ENABLE_DOCS` | `true` | Serve Swagger UI `/docs` and `/openapi.json` |
| `API_RATE_LIMIT_MAX` | `300` | Requests per 60s per IP on `/api` |
| `AUTH_RATE_LIMIT_MAX` | `60` | Requests per 15 min per IP on auth routes |
| `LOGIN_RATE_LIMIT_MAX` | `10` | Failed logins per 10 min per IP |
| `PASSWORD_RESET_RATE_LIMIT_MAX` | `10` | Password reset requests per 15 min per IP |
| `STRIPE_SECRET_KEY` | empty | Stripe secret key (`sk_test_...` / `sk_live_...`) |
| `STRIPE_PUBLISHABLE_KEY` | empty | Returned by `/api/billing/config` for Stripe.js if you add Stripe Elements |
| `STRIPE_PRO_PRICE_ID` | empty | Price ID for Pro subscription |
| `STRIPE_PRO_PRICE_LABEL` | `$19/month` | UI label for Pro plan |
| `STRIPE_WEBHOOK_SECRET` | local dev secret outside prod unless disabled | HMAC secret (`whsec_...`) — **required in production** for webhooks |
| `ALLOW_DEV_WEBHOOK_SECRET` | `true` outside prod | Set `false` to disable the local simulator webhook secret even in dev/test |
| `FREE_NOTE_LIMIT` | `3` | Max notes for `free` plan users |

Frontend: `VITE_API_URL` (empty by default; leave empty when frontend and API share an origin/proxy).

---

## 10. Production security checklist

Before exposing your app to the internet:

- [ ] `NODE_ENV=production` and `SEED_DEMO_ADMIN` not relied on (confirm `admin@fastnextjs.dev` does not exist in your prod DB).
- [ ] `COOKIE_SECURE=true` and site served over **HTTPS** only (HSTS active). Never set `COOKIE_SECURE=false` on a public HTTP site.
- [ ] `APP_URL` and `CORS_ORIGIN` set to your exact `https://` origin(s) — no `*`, no trailing path.
- [ ] `TRUST_PROXY` matches your real proxy chain (typically `1` behind Nginx/Caddy/Docker Nginx, or platform edge hop count).
- [ ] `ADMIN_EMAILS` contains only trusted admin addresses. Disable public sign-up or add an allowlist in `registerUser` if your app is invite-only.
- [ ] `RESEND_API_KEY` and verified `EMAIL_FROM` configured so password reset / verification emails actually reach users (production fails closed with `503` without a key).
- [ ] `STRIPE_WEBHOOK_SECRET` configured from the live webhook endpoint if using Stripe — never leave a custom/shared value.
- [ ] `ENABLE_DOCS=false` if you prefer not to expose public API documentation (optional — docs don't bypass auth).
- [ ] Persistent volume mounted at `/app/data` with regular off-site SQLite backups and tested restores.
- [ ] Secrets live only in environment variables / platform secret manager — `.env` and `backend/data/` are git-ignored. Rotate any secret that ever entered git history.
- [ ] If scaling beyond 1 backend replica, switch SQLite to Postgres/shared replicated storage and move rate limiting to Redis.
- [ ] Keep Bun and npm dependencies updated (`bun outdated`, `npm audit`) and review GitHub Dependabot / security alerts.
