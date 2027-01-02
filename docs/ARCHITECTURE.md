# Architecture

FastNextJS is a single-repo full-stack TypeScript starter: React frontend, Express 5/Bun backend, shared contracts, and SQLite persistence.

## Layout

```text
shared/types/                 # Shared API/domain contracts (imported by backend + frontend)
backend/src/
  app.ts                      # Express app, middleware order, route mounting
  server.ts                   # Listen + startup wiring
  auth/                       # Password hashing, sessions, CSRF/auth middleware, admin/auth routes
  middlewares/                # Helmet/CORS, rate limits, validation, error handling
  modules/
    students/                 # Demo CRUD module (in-memory)
    billing/                  # Stripe config/checkout/portal/webhook
    notes/                    # Monetized example (quota + Pro export)
frontend/src/
  features/                   # API clients + TanStack Query hooks per feature
  routes/                     # TanStack Router route objects + page components
  components/                 # Layout/Auth provider/UI primitives
scripts/                      # Scaffolder, dev runner, Stripe simulator, checks
```

## Request flow

1. Browser calls the Vite dev server (`:5173`) or Nginx (`:8080` in Docker).
2. `/api/*` is proxied to the backend (`:3000`).
3. `app.ts` applies security middleware, rate limits, JSON parsing, auth attachment, and mounts routes.
4. Routes validate input with Zod, call services, and return `{ success, data }` (or errors via the central error handler).
5. Frontend consumes responses through typed API clients and TanStack Query caches.

## Auth model

- Passwords: Argon2id (Bun) with `scrypt` fallback.
- Sessions: random token to client, SHA-256 hash in SQLite; HttpOnly cookie + optional Bearer token.
- CSRF: credentialed cookie writes require trusted `Origin` and `X-Requested-With: XMLHttpRequest`.
- Authorization: `requireAuth`, `requireRole("admin")`, `requirePlan("pro")`.

## Billing / paid-feature model

- `users.plan` (`free|pro`) is the source of truth for entitlements.
- Stripe Checkout/Portal create billing flows; `/api/billing/webhook` verifies raw-body HMAC signatures and updates plan state.
- Webhook events are deduped (`stripe_events`) and applied in timestamp order (`stripe_event_ts`) to avoid replay/stale downgrades.
- `notes` demonstrates quota enforcement (`BEGIN IMMEDIATE` transaction) and Pro-only export (`requirePlan("pro")`).

## Persistence

- SQLite (`bun:sqlite`, WAL) stores users, sessions, auth tokens, billing IDs/state, and notes.
- Schema migrations run at DB open (`migrateDbSchema`).
- Demo `students` data is intentionally in-memory; replace with a table for real apps.
