# Security Policy

## Supported Versions

Security updates are provided for the latest version on the `main` branch.

| Version | Supported |
| ------- | --------- |
| `main`  | Yes       |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, report them privately using one of the following methods:

1. **GitHub Private Vulnerability Reporting** (preferred): Open the repository's **Security** tab, click **Report a vulnerability**, and submit the details.
2. **Email**: Send a description of the vulnerability to **aysheshimaderajew600@gmail.com**.

Please include:

- A description of the issue and its potential impact
- Steps to reproduce (proof-of-concept code or curl commands if applicable)
- Affected endpoints, files, or versions

You can expect an initial response within **72 hours**. Once the vulnerability is confirmed, a fix will be prepared and released as quickly as possible, and you will be credited unless you prefer to remain anonymous.

## Scope Notes

### What this starter already includes

- Argon2id password hashing (Node `scrypt` fallback) and timing-safe login checks
- SQLite session storage with SHA-256 hashed tokens, HttpOnly `SameSite=Lax` cookies (`Secure` and `__Host-` prefix in production by default), session revocation, and multi-session management
- Email verification and password reset tokens stored hashed, single-use, and expiring
- CSRF protection (Origin allowlist + `X-Requested-With` check), strict credentialed CORS (no `*`), and IP-keyed rate limiters (API, auth, login, password reset)
- Role-based (`user`/`admin`) and plan-based (`free`/`pro`) authorization middleware, admin user management endpoints, and Stripe webhook HMAC-SHA256 verification with timestamp tolerance

Full details: [docs/SECURITY_AND_AUTH.md](docs/SECURITY_AND_AUTH.md).

### What deployers remain responsible for

- Running with `NODE_ENV=production`, `COOKIE_SECURE=true`, and HTTPS, setting exact `APP_URL` and `CORS_ORIGIN`, and configuring `TRUST_PROXY` to match the real reverse-proxy chain.
- Setting `ADMIN_EMAILS` carefully and removing/restricting open registration for private apps.
- Configuring `STRIPE_WEBHOOK_SECRET` for production webhooks and `RESEND_API_KEY` + a verified `EMAIL_FROM` for real email delivery (production fails closed with `503` when `RESEND_API_KEY` is unset; dev/test print links to server logs).
- Persistent volume backups and not running multiple backend replicas against separate local SQLite files (see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)).
- The bundled `students` module is an in-memory demonstration CRUD resource (reads are public, writes require auth). Replace or adapt its authorization rules for real business data.

Never commit `.env` files, API keys, or SQLite database files to version control.
