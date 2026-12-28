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

- **Shared types live in `shared/types/`**: If you change request/response payloads, update the shared interfaces first (and re-export from `shared/types/index.ts`) so both apps stay in sync.
- **Backend feature modules**: Keep each feature under `backend/src/modules/<feature>/` with `*.routes.ts`, `*.service.ts`, and `*.schema.ts` (Zod) — plus optional `*.controller.ts` for larger modules (`students` uses controllers; `notes` and `billing` call services from route handlers).
  - Auth and authorization middleware live in `backend/src/auth/middleware.ts` (`requireAuth`, `requireRole("admin")`, `requirePlan("pro")`). The authenticated user is on `req.authUser`, never trust a `userId` from the request body.
  - Throw `HttpError` for expected client errors (`400`, `401`, `403`, `404`, `409`) — the centralized error middleware formats the response envelope.
  - Return `{ success: true, data }` for success and let middleware return `{ success: false, message, errors }` for failures.
  - Persistent tables use `getAuthDb()` (`bun:sqlite`, WAL mode). For check-then-insert quota or uniqueness checks, wrap them in `BEGIN IMMEDIATE` / `COMMIT` transactions (see `backend/src/modules/notes/notes.service.ts`).
  - Stripe webhook raw-body handling must stay before `express.json()` and outside `/api` CSRF middleware (`backend/src/app.ts`).
- **Frontend features**: Place API calls (`api.ts`), TanStack Query hooks (`hooks.ts`), and feature-specific components in `frontend/src/features/<feature>/`.
  - Route definition files in `frontend/src/routes/` export only route objects; page components live in separate `*Page.tsx` files so Fast Refresh (`react-refresh/only-export-components`) passes.
- **TypeScript**: Keep types strict (`import type` for type-only imports, no enums under `erasableSyntaxOnly`), no `any` without justification.
- **OpenAPI**: Add new endpoints and schemas to `backend/src/openapi.ts` so `/docs` stays accurate.

## Adding a New Module (Example)

When adding a feature (e.g., `courses`), follow the complete step-by-step guide in [docs/TUTORIAL_ADD_FEATURE.md](docs/TUTORIAL_ADD_FEATURE.md):

1. Add shared types in `shared/types/course.ts` and export them from `shared/types/index.ts`.
2. Create `backend/src/modules/courses/` with schema, service, and routes, then mount in `backend/src/app.ts` (`app.use("/api/courses", coursesRouter)`).
3. Add OpenAPI paths/schemas in `backend/src/openapi.ts`.
4. Add frontend API hooks in `frontend/src/features/courses/`, page in `frontend/src/routes/courses/CoursesPage.tsx`, route-only file `frontend/src/routes/courses.tsx`, and register the route in `frontend/src/router.tsx`.
5. Add integration tests in `backend/tests/courses.test.ts` (use unique emails and promote admins via SQL updates on `getAuthDb()` since all test files share one `:memory:` SQLite DB) and update `README.md` API docs.

## Contributing to Other Open-Source Projects and the Linux Kernel

Want to practice contributing to external projects — including Linux userspace tools or the Linux kernel itself?

- Read [docs/CONTRIBUTING_TO_LINUX_AND_OSS.md](docs/CONTRIBUTING_TO_LINUX_AND_OSS.md) for:
  - Finding and vetting real `good first issue`s with `scripts/find-oss-issues.mjs`
  - AI-assistance disclosure policies, issue claiming etiquette, and non-spam PR practices
  - The Linux kernel **mailing-list** workflow (why GitHub PRs to `torvalds/linux` don't count), DCO sign-offs, `checkpatch.pl`, `get_maintainer.pl`, and `git send-email`
- Use `scripts/linux-patch.mjs` inside a kernel source tree to format a patch, run checks, and print the `git send-email` command for manual review.
- Never submit unreviewed, untested, or automated spam PRs in the name of this project or your GitHub account.

## Reporting Bugs or Proposing Features

- Search existing issues first to avoid duplicates.
- Use the bug report or feature request issue templates and include clear reproduction steps.
- Security vulnerabilities must be reported privately per [SECURITY.md](SECURITY.md), never as public issues.
