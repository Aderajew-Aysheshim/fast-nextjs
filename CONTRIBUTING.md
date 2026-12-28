# Contributing to FastNextJS

Thank you for considering contributing to **FastNextJS**! Contributions of all kinds are welcome — bug fixes, new features, documentation improvements, tests, and ideas.

## Code of Conduct

This project adheres to a [Code of Conduct](CODE_OF_CONDUCT.md). By participating, you are expected to uphold it.

## Prerequisites

- **Bun** 1.3+ (backend runtime, tests, and root helper scripts)
- **Node.js** 22+ and **npm** (frontend Vite toolchain)

## Local Setup

1. Fork and clone the repository:

   ```bash
   git clone https://github.com/<your-username>/fast-nextjs.git
   cd fast-nextjs
   ```

2. Install dependencies:

   ```bash
   cd backend && bun install && cd ..
   cd frontend && npm install && cd ..   # or: bun install
   ```

3. Start both dev servers:

   - Backend (`http://localhost:3000`): `cd backend && bun run dev`
   - Frontend (`http://localhost:5173`): `cd frontend && npm run dev`
   - Or both together from the root: `bun run dev`

## Branch & Pull Request Workflow

1. Create a branch from `main`:
   - `feat/short-description` for features
   - `fix/short-description` for bug fixes
   - `docs/short-description` for documentation
   - `chore/short-description` for maintenance
2. Make focused, minimal changes. Avoid unrelated formatting churn.
3. Add or update tests for backend behavior changes (`backend/tests/`).
4. Run all checks before opening a PR:

   ```bash
   bun run typecheck
   bun run test
   bun run lint
   bun run build
   ```

5. Open a pull request against `main` and fill out the pull request template. CI must pass before merging.

## Commit Messages

Use clear, imperative commit messages (Conventional Commits encouraged):

```text
feat: add pagination to students endpoint
fix: handle empty search query correctly
docs: clarify environment variable setup
test: cover duplicate email on update
```

## Project Conventions

- **Shared types live in `shared/types/`**: If you change request/response payloads, update the shared interfaces first so both apps stay in sync.
- **Backend feature modules**: Keep each feature under `backend/src/modules/<feature>/` with `*.routes.ts`, `*.controller.ts`, `*.service.ts`, and `*.schema.ts` (Zod).
  - Controllers handle HTTP (`req`/`res`) only; business rules belong in the service layer.
  - Throw `HttpError` for expected client errors (`400`, `404`, `409`) — the centralized error middleware formats the response envelope.
  - Return `{ success: true, data }` for success and let middleware return `{ success: false, message, errors }` for failures.
- **Frontend features**: Place API calls, TanStack Query hooks, and feature-specific components in `frontend/src/features/<feature>/`.
  - Route definition files in `frontend/src/routes/` export route objects; page components live in separate `*Page.tsx` files so Fast Refresh stays happy.
- **TypeScript**: Keep types strict (`import type` for type-only imports), no `any` without justification.

## Adding a New Module (Example)

When adding a feature (e.g., `courses`):

1. Add shared types in `shared/types/course.ts` and export them from `shared/types/index.ts`.
2. Create `backend/src/modules/courses/` with schema, service, controller, and routes, then mount in `backend/src/app.ts` (`app.use("/api/courses", coursesRoutes)`).
3. Add frontend API hooks in `frontend/src/features/courses/` and routes in `frontend/src/routes/courses/`, then register the route in `frontend/src/router.tsx`.
4. Add integration tests and update `README.md` API docs.

## Reporting Bugs or Proposing Features

- Search existing issues first to avoid duplicates.
- Use the bug report or feature request issue templates and include clear reproduction steps.
