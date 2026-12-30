# Quickstart

This guide takes you from zero to a running FastNextJS app with a registered user, a Pro upgrade, and a working API call.

## 1. Install prerequisites

- **Bun 1.3+**: <https://bun.sh> (backend runtime and tests). Verify with `bun --version`.
- **Node.js 22+ and npm**: <https://nodejs.org> (frontend Vite build and running `.mjs` helper scripts). Verify with `node --version`.
- **Git**: verify with `git --version`.

The CLI scaffolder itself needs Node 20+ and `bun` on your `PATH` (it checks for Bun before installing backend dependencies).

## 2. Create your app

```bash
bunx github:Aderajew-Aysheshim/fast-nextjs my-saas
cd my-saas
```

Or with Node/npm:

```bash
npx github:Aderajew-Aysheshim/fast-nextjs my-saas
cd my-saas
```

What happens automatically:

1. Clones `main` from GitHub (shallow, single branch) into `my-saas`.
2. Deletes the template's `.git` folder and runs `git init -b main` so your project starts on a fresh `main` branch with no template history. Your files are ready for your own first commit (`git add -A && git commit -m "Initial commit"`).
3. Replaces the root `package.json` `name` with a slugified version of `my-saas`.
4. Copies `backend/.env.example` to `backend/.env`.
5. Runs `bun install` in `backend/` and `npm install` in `frontend/`.

To skip automatic installation (for example on a slow connection or to inspect files first), add `--no-install`:

```bash
bunx github:Aderajew-Aysheshim/fast-nextjs my-saas --no-install
```

If you skipped install (or cloned manually):

```bash
cd backend && bun install && cd ..
cd frontend && npm install && cd ..
```

## 3. Start both servers

From your project root:

```bash
bun run dev
```

This starts:
- Backend API (Bun `--watch`) at `http://localhost:3000`
- Frontend Vite dev server at `http://localhost:5173` (proxying `/api` and `/health` to `:3000`)

Or run them in two terminals:

```bash
# Terminal 1
cd backend
bun run dev

# Terminal 2
cd frontend
npm run dev
```

Visit **<http://localhost:5173>** and **<http://localhost:3000/docs>** (Swagger UI).

## 4. Create an account and explore

1. Click **Sign up** (or visit `http://localhost:5173/register`). Enter a name, email, and password (minimum 10 characters).
   - On success you are immediately signed in with an HttpOnly session cookie.
   - Because `RESEND_API_KEY` is unset locally, verification links are printed in the backend terminal (and returned as a `devToken` in API responses in non-production when `EXPOSE_DEV_TOKENS` is on).
2. Try demo credentials seeded in development:
   - Email: `admin@fastnextjs.dev`
   - Password: `Admin12345!`
   - This account has the `admin` role, so **Admin** appears in the navbar (`/admin`).
3. Open **Account** (`/account`) to change your password, review active sessions, or revoke devices.

## 5. Try the Pro plan workflow

1. Go to **Pro Notes** (`/notes`) and sign in (if you are not already).
2. Create 3 notes. The usage meter fills to `3 of 3` (100%).
3. Try creating a 4th note — it is rejected with HTTP `403` (`Plan limit reached`).
4. Click **Upgrade to Pro**. With no Stripe keys set, a local simulation card appears showing the exact command with your email prefilled. Run that command in a separate terminal from your project root:

   ```bash
   node scripts/simulate-stripe-event.mjs --email "your-email@example.com"
   ```

5. Click **Refresh plan** on the page. Your plan badge switches to **PRO**:
   - Create unlimited notes.
   - Click **Export CSV (Pro)** to download `fastnextjs-notes.csv`.

Inspect the database directly (optional):

```bash
sqlite3 backend/data/fastnextjs.sqlite "SELECT email, role, plan FROM users;"
```

(Or use any SQLite browser on `backend/data/fastnextjs.sqlite`.)

## 6. Call the API with curl (Bearer token)

The API returns a Bearer token on login in addition to setting the cookie — handy for scripts and Swagger:

```bash
# Login and extract token with bun/jq (bash example using node):
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"your-email@example.com","password":"YourPassword123!"}' \
  | node -e "process.stdin.on('data',d=>{console.log(JSON.parse(d).data.token)})")

# Use Bearer token (no CSRF header needed)
curl -s http://localhost:3000/api/notes -H "Authorization: Bearer $TOKEN"
curl -s -X POST http://localhost:3000/api/notes \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"title":"From curl","content":"Hello from the API"}'
```

## 7. Run tests and production builds

```bash
# From project root
bun run typecheck
bun run test
bun run lint
bun run build
```

Frontend production bundle lands in `frontend/dist/`. Backend runs directly on Bun:

```bash
cd backend
bun run start
```

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `Cannot find module` on startup | Dependencies were skipped. Run `cd backend && bun install` and `cd frontend && npm install`. |
| `login` returns 401 or browser doesn't stay logged in | Check you are visiting `http://localhost:5173` (same origin as Vite proxy) and not mixing `127.0.0.1:5173` with `localhost:5173`. Cookies are host-specific. |
| Writes return `403` (`CSRF`) with cookies in curl | Add `-H "Origin: http://localhost:5173"` or `-H "X-Requested-With: XMLHttpRequest"`, or use `Authorization: Bearer <token>`. |
| CORS errors in browser console | Add your frontend origin to `CORS_ORIGIN` (comma-separated, no wildcard `*`) in `backend/.env` and restart backend. |
| `no such table` or `no such column` errors on an old database | Restart the backend — `migrateDbSchema` runs idempotently at startup and lazily for feature tables. |
| Port 3000 already in use | Change `PORT` in `backend/.env` and `server.proxy` target in `frontend/vite.config.ts` (or set `VITE_API_URL=http://localhost:<port>` in `frontend/.env` and add that origin to `CORS_ORIGIN`). |
| Stripe webhook returns 400 | Confirm `STRIPE_WEBHOOK_SECRET` matches the endpoint in Stripe Dashboard, and that nothing parses the body as JSON before `/api/billing/webhook` (already mounted with `express.raw` before `express.json` in `src/app.ts`). |

Next: [Build a full feature from scratch](TUTORIAL_ADD_FEATURE.md) or read the [Deployment guide](DEPLOYMENT.md).
