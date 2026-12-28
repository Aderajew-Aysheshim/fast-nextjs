# Full Stack TypeScript Starter Kit

![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-Runtime-000000?style=for-the-badge&logo=bun)
![React](https://img.shields.io/badge/React-61DAFB?style=for-the-badge&logo=react&logoColor=black)
![TanStack](https://img.shields.io/badge/TanStack-Router%20%26%20Query-FF4154?style=for-the-badge)
![License](https://img.shields.io/badge/License-MIT-green?style=for-the-badge)

A reusable, end-to-end type-safe full-stack boilerplate: **Bun + Express 5** API, **React 19 + Vite** client, **TanStack Router**, **TanStack Query**, and **shared TypeScript contracts** in `/shared`.

---

## Features

- **Bun + Express 5 backend** with modular feature architecture (`routes` -> `controller` -> `service`)
- **Full Students CRUD API** with search, duplicate-email protection, and proper HTTP status codes
- **Zod request validation** with field-level error responses and centralized error/404 middleware
- **Shared TypeScript types** (`Student`, `CreateStudentInput`, `UpdateStudentInput`, `ApiResponse`, `HealthStatus`) imported directly by both frontend and backend — zero type duplication
- **TanStack Router** with type-safe routes, URL-synced search params, link preloading, and a custom 404 page
- **TanStack Query** for server state, caching, optimistic-friendly cache invalidation, and background health polling
- **Responsive UI** with dark-mode support, dashboard metrics, live API status badge, student management, and detail/edit views
- **Integration tests** with `bun:test` and lint/typecheck/build scripts

---

## Architecture

```text
Frontend (React + TanStack Router + TanStack Query)
        |  fetch /api/students, /health (Vite dev proxy -> :3000)
        v
Backend (Bun + Express 5)
        |  Middlewares: CORS, JSON, request logger, Zod validate, error handler
        v
Feature Modules (Controller -> Service -> in-memory store)
        ^
        |  Both sides import
Shared Types (/shared/types)
```

## Project Structure

```text
full-stack-typescript-starter-kit/
├── backend/
│   ├── src/
│   │   ├── modules/
│   │   │   └── students/
│   │   │       ├── students.routes.ts
│   │   │       ├── students.controller.ts
│   │   │       ├── students.service.ts
│   │   │       └── students.schema.ts
│   │   ├── middlewares/
│   │   │   ├── error-handler.ts
│   │   │   ├── request-logger.ts
│   │   │   └── validate.ts
│   │   ├── utils/
│   │   │   └── http-error.ts
│   │   ├── app.ts
│   │   └── server.ts
│   ├── tests/
│   │   └── students.test.ts
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── routes/
│   │   ├── features/
│   │   │   ├── health/
│   │   │   └── students/
│   │   ├── components/
│   │   ├── lib/
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── router.tsx
│   └── package.json
├── shared/
│   └── types/
│       ├── api.ts
│       ├── student.ts
│       └── index.ts
├── scripts/
│   └── dev.ts
└── README.md
```

---

## Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime (backend) | Bun |
| Backend framework | Express 5, CORS, Zod |
| Frontend | React 19, Vite 8, TypeScript |
| Routing & data | TanStack Router, TanStack Query |
| Testing | `bun:test` |

---

## Getting Started

### Prerequisites

- [Bun](https://bun.sh) 1.3+ (backend runtime, tests, and root scripts)
- Node.js 22+ and npm (frontend Vite toolchain)

### 1. Clone and install

```bash
git clone https://github.com/Aderajew-Aysheshim/Full-Stack-TypeScript-starter-kit.git
cd Full-Stack-TypeScript-starter-kit

cd backend && bun install && cd ..
cd frontend && npm install && cd ..   # or: bun install
```

### 2. Run both apps

Run each in its own terminal:

```bash
# Terminal 1 — API on http://localhost:3000
cd backend
bun run dev

# Terminal 2 — Web app on http://localhost:5173
cd frontend
npm run dev
```

Or run both together from the repository root (requires Bun and npm):

```bash
# After completing the install steps above:
bun run dev
```

The frontend dev server proxies `/api` and `/health` to `http://localhost:3000`, so CORS is seamless in development.

---

## Environment Variables

Copy the example files if you want to customize defaults:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env
```

| File | Variable | Default | Description |
| --- | --- | --- | --- |
| `backend` | `PORT` | `3000` | HTTP port the API listens on |
| `backend` | `CORS_ORIGIN` | reflect origin | Comma-separated allowed origins |
| `frontend` | `VITE_API_URL` | `""` (uses proxy) | API base URL override (e.g. `http://localhost:3000`) |

> The API uses an in-memory store seeded with 4 sample students. Data resets when the backend restarts.

---

## API Reference

All JSON endpoints return a consistent envelope:

- Success: `{ "success": true, "data": ... }`
- Error: `{ "success": false, "message": "...", "errors": [{ "field": "...", "message": "..." }] }`

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/` | API metadata |
| `GET` | `/health` | Health check with uptime and timestamp |
| `GET` | `/api/students` | List students (optional `?search=` filter on name/email/major) |
| `GET` | `/api/students/:id` | Get a student by ID (`404` if not found) |
| `POST` | `/api/students` | Create a student (`201`, `400` validation, `409` duplicate email) |
| `PUT` / `PATCH` | `/api/students/:id` | Update one or more fields (`200`, `400`, `404`, `409`) |
| `DELETE` | `/api/students/:id` | Delete a student (`204`, `404`) |

### Student shape

```ts
export interface Student {
  id: number;
  name: string;
  email: string;
  age: number;
  major: string;
  createdAt: string;
  updatedAt: string;
}
```

### Create a student

```bash
curl -X POST http://localhost:3000/api/students \
  -H "Content-Type: application/json" \
  -d '{"name":"Eve Adams","email":"eve@example.com","age":23,"major":"Biology"}'
```

---

## Available Scripts

### Root (`bun run <script>`)

| Script | Action |
| --- | --- |
| `dev` | Starts backend and frontend together |
| `dev:backend` / `dev:frontend` | Starts one app |
| `test` | Runs backend tests (`bun:test`) |
| `typecheck` | Runs TypeScript checks on backend and frontend |
| `build` | Typechecks and builds the frontend for production |
| `lint` | Runs ESLint on the frontend |

### Backend (`backend/`)

| Script | Command | Action |
| --- | --- | --- |
| `bun run dev` | `bun --watch src/server.ts` | Dev server with hot reload |
| `bun run start` | `bun src/server.ts` | Run server without watch mode |
| `bun run typecheck` | `tsc --noEmit` | Strict TypeScript check |
| `bun run test` / `bun test` | `bun test` | Integration test suite |

### Frontend (`frontend/`)

| Command | Action |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Typecheck and build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript project check |

---

## Frontend Routes

| URL | Page |
| --- | --- |
| `/` | Dashboard: API health, aggregate stats, architecture overview |
| `/students` | Student CRUD: create, inline edit, delete, URL-synced search (`?search=...`) |
| `/students/:studentId` | Student detail view with inline editing |

## License

MIT
