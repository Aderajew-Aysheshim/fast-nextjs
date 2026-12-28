# Full-Stack TypeScript Starter Kit — Backend

Express 5 API running on Bun with feature modules, Zod validation, and shared TypeScript types from `../shared`.

## Setup

```bash
bun install
```

## Scripts

```bash
bun run dev         # Start with hot reload on http://localhost:3000
bun run start       # Start without watch mode
bun run typecheck   # TypeScript type check
bun run test        # Run bun:test integration tests
```

## Endpoints

- `GET /health`
- `GET /api/students` (optional `?search=`)
- `GET /api/students/:id`
- `POST /api/students`
- `PUT` / `PATCH /api/students/:id`
- `DELETE /api/students/:id`

Configuration is read from `PORT` and `CORS_ORIGIN` (see `.env.example`). Data is stored in memory for demonstration purposes.
