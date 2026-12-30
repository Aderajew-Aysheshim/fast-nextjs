# Monetization Playbook

This starter is MIT-licensed and built so you can make money from what you build. There are four practical ways to monetize with FastNextJS — you can combine them.

| Model | How you make money | Built-in support in this repo |
| --- | --- | --- |
| **1. Hosted SaaS subscriptions** | Charge monthly/annual for Pro access | Full Stripe Checkout + Billing Portal + signed webhooks + `requirePlan` + free quotas (live code) |
| **2. Paid Pro / commercial edition** | Sell access to extra modules, closed-source Pro repo, or self-hosted license via Lemon Squeezy, Polar.sh, or Gumroad | Clean `plan` column + module separation makes feature-gating trivial |
| **3. GitHub Sponsors & funding** | Recurring donations from developers who use your open-source version | `.github/FUNDING.yml` included |
| **4. Client builds & retainers** | Build custom SaaS apps for clients using this starter, charge setup + monthly maintenance | CLI scaffolder (`bunx github:Aderajew-Aysheshim/fast-nextjs ...`) spins up client projects in minutes |

---

## Model 1: Hosted SaaS with Stripe Billing (works out of the box)

### What already exists in the code

| Piece | File |
| --- | --- |
| Plan field on users (`free` / `pro`), `stripe_customer_id`, `stripe_subscription_id`, `stripe_event_ts`, and `stripe_events` dedupe table | `backend/src/auth/db.ts` (migrated automatically) |
| Plan guard (`requirePlan("pro")` — admins bypass for testing) | `backend/src/auth/middleware.ts` |
| Stripe HTTP client (Checkout sessions, Billing Portal sessions — uses `fetch`, no heavy SDK needed) | `backend/src/modules/billing/stripe.ts` |
| Webhook HMAC-SHA256 verification (raw body + 300s timestamp check + `timingSafeEqual`) | `backend/src/modules/billing/stripe.ts` |
| Webhook event handler (`handleStripeEvent`) | `backend/src/modules/billing/service.ts` |
| REST endpoints (`/api/billing/config`, `/checkout`, `/portal`, `/webhook`) | `backend/src/modules/billing/routes.ts` |
| Example paid module: free quota + Pro-only CSV export | `backend/src/modules/notes/` |
| Frontend Pro workspace with quota meter, upgrade button, checkout redirect, CSV download | `frontend/src/routes/notes/NotesPage.tsx` |
| Local signed webhook simulator (no Stripe account required) | `scripts/simulate-stripe-event.mjs` |

### Exact subscription state machine

`handleStripeEvent` resolves which user an event belongs to in this priority order:
1. `client_reference_id` or `metadata.user_id` (our Checkout sessions always include `client_reference_id` and `metadata[user_id]` and `subscription_data[metadata][user_id]` — so upgrades reliably find the exact user even if they paid with a different email!).
2. `customer` (`stripe_customer_id` already saved on user).
3. `customer_details.email`, `customer_email`, or `metadata.email` matched against user email (case-insensitive lookup in `getUserRowByEmail`).

Plan updates per event type:

| Stripe event | Action on user |
| --- | --- |
| `checkout.session.completed` | Only `mode="subscription"` and `payment_status` in `{ "paid", "no_payment_required" }` -> `plan = "pro"`, saves `stripe_customer_id` and `stripe_subscription_id`; other checkouts are ignored |
| `customer.subscription.created` / `customer.subscription.updated` | `status` in `{ "active", "trialing" }` -> `pro`; any other status (`canceled`, `unpaid`, `past_due` once Stripe moves status, etc.) -> `free` |
| `customer.subscription.deleted` | `plan = "free"` when the event is not stale and matches the current `stripe_subscription_id` (keeps `stripe_customer_id` so future checkout reuses the same Stripe Customer) |
| `invoice.payment_failed` | Writes audit log `billing.invoice_payment_failed`; keeps current plan during Stripe's grace/dunning window until `customer.subscription.updated` reports a non-active status |

Notes on behavior:
- Event IDs are recorded in `stripe_events` (`INSERT OR IGNORE`) for durable deduplication, and events are applied only when newer than `users.stripe_event_ts` so delayed/replayed events cannot downgrade a current subscriber. Customer-ID collisions are logged (`billing.customer_conflict`) and refused rather than overwriting another user's billing record.
- Downgrading does **not** wipe user data (e.g., Notes stay in SQLite, but free-tier creation and Pro export are blocked until back within plan).
- Every plan change writes a privacy-preserving JSON audit log (`billing.plan_changed`, `via: "stripe_webhook"`).

### Step-by-step: set up Stripe in Test Mode first

1. **Activate Stripe account** at <https://dashboard.stripe.com> and toggle **Test mode** on (top-left).
2. **Create a Product and Price**:
   - Go to **Product catalog -> Add product**.
   - Name: e.g. `My SaaS Pro`.
   - Pricing model: **Standard pricing**, **Recurring**, amount `19.00`, billing period **Monthly** (or yearly — create both if you offer annual billing).
   - Click **Save product**. On the product page, copy the **Price ID** starting with `price_` (NOT `prod_` — using `prod_` causes checkout to fail).
3. **Configure Customer Portal** (required before Portal sessions can open):
   - Go to **Settings -> Billing -> Customer portal** (`https://dashboard.stripe.com/settings/billing/portal`).
   - Turn on **Cancel subscriptions** (choose immediately or at period end), **Update payment methods**, and optionally **Switch plans**.
   - Click **Save**. Without saving portal settings, Stripe API returns an error and `/api/billing/portal` responds `502` with Stripe's message.
4. **Set backend env vars** in `backend/.env` (or root `.env` for Docker Compose):
   ```dotenv
   APP_URL=http://localhost:5173
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_PRO_PRICE_ID=price_...
   STRIPE_PRO_PRICE_LABEL=$19/month
   STRIPE_WEBHOOK_SECRET=whsec_...
   ```
5. **Get `STRIPE_WEBHOOK_SECRET`** (two ways):
   - **For local development** with the Stripe CLI:
     1. Install Stripe CLI (`https://docs.stripe.com/stripe-cli`) and run `stripe login`.
     2. Run:
        ```bash
        stripe listen --forward-to localhost:3000/api/billing/webhook
        ```
     3. Copy the `Ready! Your webhook signing secret is whsec_...` line into `STRIPE_WEBHOOK_SECRET` in `backend/.env` and restart `bun run dev` in `backend/`.
     4. Keep `stripe listen` running; Stripe test events will hit your local endpoint with real HMAC signatures.
   - **For production**: Stripe Dashboard -> **Developers -> Webhooks -> Add endpoint**:
     - Endpoint URL: `https://app.yourdomain.com/api/billing/webhook`
     - Events:
       - `checkout.session.completed`
       - `customer.subscription.created`
       - `customer.subscription.updated`
       - `customer.subscription.deleted`
       - `invoice.payment_failed`
     - Create endpoint, open it, click **Reveal** under **Signing secret**, and copy `whsec_...` to your production `STRIPE_WEBHOOK_SECRET`. Restart the backend container.
6. **Test a real checkout**:
   - With Stripe test keys set and `stripe listen` running, click **Upgrade to Pro** on `/notes`. You redirect to Stripe's hosted Checkout page.
   - Use Stripe test card `4242 4242 4242 4242`, any future expiry, any CVC, any name/ZIP.
   - Complete checkout -> Stripe sends `checkout.session.completed` (and `customer.subscription.created`) to your webhook -> your user becomes `pro` -> browser lands on `/notes?upgraded=1`.
   - Click **Manage billing** -> cancel subscription in the Customer Portal -> when Stripe cancels the subscription, `customer.subscription.deleted` downgrades `plan` to `free`.
   - Promo codes are enabled (`allow_promotion_codes: "true"`) — create coupons in Stripe Dashboard -> **Product catalog -> Coupons** to run launch discounts.

### Customizing Stripe URLs and plans when building your own product

- The starter redirects Checkout success/cancel to `/notes?upgraded=1` and `/notes?checkout=canceled`, and Portal returns to `/notes`. Once you replace Pro Notes with your own paid product, update these three strings in `backend/src/modules/billing/stripe.ts` (`success_url`, `cancel_url`, `return_url`) to your own dashboard route.
- **Adding a second plan (e.g., `team`)**:
  1. Extend `PlanTier` in `shared/types/auth.ts` (add `"team"`), update `handleStripeEvent` in `service.ts` to inspect `price` ID or `metadata.plan` on the subscription and map it to `"free" | "pro" | "team"`, and create `requirePlan("pro", "team")` on routes (since `requirePlan` accepts `...plans: PlanTier[]`, you don't even need to change middleware!).
- **Quota-based monetization** (limits like seats, storage GB, projects, AI credits):
  - Store usage in a SQLite table scoped by `user_id`, compute current usage in your service, wrap "check usage + insert" inside a transaction (`BEGIN IMMEDIATE` — see `notes.service.ts` `createNoteForUser` for the exact race-safe pattern) and throw `HttpError.forbidden(...)` when over limit.

---

## Model 2: Sell a Pro edition or self-hosted commercial version

Many successful developer tools are **open-core**: an MIT core that builds trust and community, plus paid Pro extensions for teams or businesses.

How to structure it:
1. **Core repository (public, MIT)**: FastNextJS + your open features. Anyone can self-host and pay you nothing — and that is fine, because it drives adoption and SEO.
2. **Pro repository (private)**: paid modules (e.g., SSO/SAML, team seats & roles, white-label branding, audit log export, integrations) living in separate folders (`backend/src/modules/sso/`, `frontend/src/features/teams/`).
   - Protect them with `requirePlan("pro")` or a license-key entitlement field on `users.plan`.
   - Ship Pro customers access via **GitHub repository collaborator invites** (automated by Lemon Squeezy and Polar.sh "GitHub repo access" benefits) or downloadable ZIP releases on private S3/R2 links.
3. **Checkout without writing billing code**: use a **Merchant of Record (MoR)** platform — they legally resell your software and handle global **VAT/GST/sales tax collection and remittance**, invoices, and chargebacks for you:
   - **Polar.sh** — developer-friendly, supports GitHub repo access benefits, subscriptions + one-time purchases.
   - **Lemon Squeezy** — subscriptions, license keys, file downloads, GitHub repo access integrations.
   - **Gumroad** — simplest for one-time template/boilerplate sales ("Buy this SaaS boilerplate for $49").
4. **License honesty**: Keep the original `LICENSE` (MIT copyright notice) in copies of MIT code. MIT permits commercial use, modification, and sublicensing, as long as the copyright and permission notice are retained in substantial portions of the software. Put your own license terms on your separately-authored Pro modules.

---

## Model 3: GitHub Sponsors and funding links

This repository includes `.github/FUNDING.yml`:

```yaml
github: Aderajew-Aysheshim
```

To make the **Sponsor** button appear on GitHub for your account:

1. Enroll in GitHub Sponsors: open <https://github.com/sponsors> while signed in as `Aderajew-Aysheshim` and complete the profile and payout setup (bank account or Stripe payout onboarding required by GitHub). GitHub takes 0% platform fee on personal sponsorships (payment processing applies).
2. Create 2–3 meaningful tiers, for example:
   - **$5/mo Supporter**: name in `BACKERS.md`, Sponsor badge on profile.
   - **$15/mo Backer**: monthly roadmap vote, behind-the-scenes changelog.
   - **$50/mo Sponsor / small team**: priority issue triage, monthly office-hours Q&A, logo on README sponsors section.
3. Optional extra funding links in `.github/FUNDING.yml` (you can list up to 4 GitHub accounts and 1 `custom` link or 4 custom links depending on platform — check GitHub's FUNDING syntax: `github` accepts array up to 4, `custom` accepts array up to 4):
   ```yaml
   github: Aderajew-Aysheshim
   custom:
     - https://ko-fi.com/your-handle
     - https://buymeacoffee.com/your-handle
   ```
4. For users of your scaffolded apps, they inherit `.github/FUNDING.yml` pointing to you — great if you want to offer support/sponsorship to downstream developers (or replace it with your client's username when delivering client work).

---

## Model 4: Client projects, consulting, and retainers

Because FastNextJS is MIT, you can deliver unlimited commercial client projects with it.

- **Package it as a fixed-scope launch**: "MVP SaaS launch in 2 weeks — auth, roles, Stripe subscriptions, admin panel, Docker deployment." Charge a fixed build fee (`$2,000–$10,000+` depending on your market and feature scope).
- **Recurring revenue with care plans**: offer monthly hosting/maintenance retainers (`$150–$800/mo` for updates, backups, monitoring, small changes).
- **White-label templates**: sell niche-specific vertical starters built on FastNextJS (booking SaaS, invoice SaaS, membership portal) on Gumroad/Lemon Squeezy.

---

## Pricing your SaaS (practical rules of thumb)

### Tier design pattern

| Tier | Target user | Suggested limits | Example price |
| --- | --- | --- | --- |
| Free | Evaluation / individual hobbyist | Core feature with tight limit (e.g., 3 projects / notes) | `$0` |
| Pro (monthly) | Solo professional / power user | Unlimited core usage + Pro exports/features | `$19/mo` |
| Pro (annual) | Committed users | Same features, 2 months free (`$190/yr`) | ~17–20% discount |
| Team / Business (later) | Teams (once you add multi-user orgs) | Per-seat pricing (`$12–$29/seat/mo`) | Add once you have org/team models |

Add annual plans by creating a second Stripe recurring Price (yearly interval) and a second Checkout flow or a plan toggle — you can pass different `price` IDs in `stripe.ts` and map both to `plan = "pro"` (or add `"pro_annual"` handling by reading subscription interval).

### Unit economics to keep in mind

- Stripe charges payment processing (commonly around `2.9% + $0.30` per transaction for US cards — check your region's current Stripe pricing) plus Stripe Billing recurring billing fees (commonly ~`0.7%` on billing volume for standard billing features — verify on Stripe's pricing page for your country).
- Low-price monthly plans (`$3/mo`) get eaten alive by the fixed `$0.30` per-transaction fee and churn; `$15–$29/mo` is a much healthier floor for B2B/prosumer SaaS.
- Merchants of Record (Polar, Lemon Squeezy, Paddle) take a higher percentage fee (often around `5% + $0.50`, check current rates) **but** remove VAT/sales tax compliance overhead globally — often worth it when starting out.

### Simple SQL checks against your SQLite database

Run against a consistent copy (or live DB read query):

```sql
SELECT plan, role, COUNT(*) AS count FROM users GROUP BY plan, role;
SELECT COUNT(*) AS new_users_7d FROM users WHERE created_at >= datetime('now', '-7 days');
```

Track weekly: visitors -> signups (activation) -> Pro conversion % -> churn % (cancellations / active subscribers). The highest-leverage improvements are almost always:
1. Making the free tier genuinely useful so people activate.
2. Putting a clear paywall boundary on the feature users feel the pain of hitting (`requirePlan` + visible quota meter — exactly like `/notes`).
3. Reducing failed payments via Stripe Smart Retries / dunning emails in Stripe Dashboard -> Settings -> Billing.
