# Full-Stack TypeScript Starter Kit — Frontend

React 19 + Vite + TypeScript client using TanStack Router, TanStack Query, and shared types from `../shared`.

## Setup

```bash
npm install   # or: bun install
```

## Scripts

```bash
npm run dev         # Start Vite dev server on http://localhost:5173 (proxies /api and /health to :3000)
npm run build       # Typecheck and build for production
npm run preview     # Preview the production build
npm run lint        # ESLint
npm run typecheck   # TypeScript project check
```

Start the backend (`cd ../backend && bun run dev`) first for live data and API health status.

## Structure

- `src/routes/` — TanStack Router route definitions and page components
- `src/features/` — Feature modules (`students`, `health`) with API clients, hooks, and UI components
- `src/components/` — Shared layout and feedback UI
- `src/lib/` — Typed fetch wrapper, query client, and error helpers
- `src/router.tsx` — Router instance and route tree registration
