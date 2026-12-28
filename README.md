<div align="center">

# ⚡ FastNextJS

**Fast, production-ready full-stack TypeScript starter kit — Bun, Express 5, React 19, TanStack Router & Query, Zod, and shared types.**

[![CI](https://github.com/Aderajew-Aysheshim/fast-nextjs/actions/workflows/ci.yml/badge.svg)](https://github.com/Aderajew-Aysheshim/fast-nextjs/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?logo=typescript&logoColor=white)
![Bun](https://img.shields.io/badge/Bun-Runtime-000000?logo=bun&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)

</div>

> **Why FastNextJS?** Get a batteries-included full-stack TypeScript foundation in minutes — no type duplication, no stale boilerplate UI, and clean feature modules on both sides of the stack.

---

## ✨ Features

- **Bun + Express 5 backend** with modular feature architecture (`routes` -> `controller` -> `service`)
- **Full Students CRUD API** with search, duplicate-email protection, and proper HTTP status codes
- **Zod request validation** with field-level error responses and centralized error/404 middleware
- **Shared TypeScript types** (`Student`, `CreateStudentInput`, `UpdateStudentInput`, `ApiResponse`, `HealthStatus`) in `shared/types/` imported directly by both frontend and backend
- **TanStack Router** with type-safe routes, URL-synced search params, link preloading, and a custom 404 page
- **TanStack Query** for server-state caching, background refetching, and automatic cache invalidation
- **Responsive UI** with dark-mode support, dashboard metrics, live API status badge, student management, and detail/edit views
- **Open-source ready**: MIT license, CI workflow, integration tests, contribution guide, issue/PR templates, and security policy

---

## 🧠 Architecture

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

## 📁 Project Structure

```text
fast-nextjs/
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
├── .github/
│   ├── workflows/ci.yml
│   ├── ISSUE_TEMPLATE/
│   └── pull_request_template.md
├── scripts/
│   └── dev.ts
├── CONTRIBUTING.md
├── CODE_OF_CONDUCT.md
├── SECURITY.md
├── LICENSE
└── README.md
```

---

## 🛠️ Tech Stack

| Layer | Technology |
| --- | --- |
| Runtime (backend) | Bun |
| Backend framework | Express 5, CORS, Zod |
| Frontend | React 19, Vite 8, TypeScript |
| Routing & data | TanStack Router, TanStack Query |
| Testing & CI | `bun:test`, GitHub Actions |

---

## 🚀 Getting Started

### Prerequisites

- [Bun](https://bun.sh) 1.3+ (backend runtime, tests, and root scripts)
- Node.js 22+ and npm (frontend Vite toolchain)

### 1. Clone and install

```bash
git clone https://github.com/Aderajew-Aysheshim/fast-nextjs.git
cd fast-nextjs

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

Or run both together from the repository root (after installing dependencies):

```bash
bun run dev
```

The frontend dev server proxies `/api` and `/health` to `http://localhost:3000`, so requests are same-origin in development.

---

## 🔐 Environment Variables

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

> The API uses an in-memory store seeded with 4 sample students. Data resets when the backend restarts. For production deployments, connect your preferred database and add authentication.

---

## 📡 API Reference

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

## 🧪 Available Scripts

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

| Command | Action |
| --- | --- |
| `bun run dev` | Dev server with hot reload (`bun --watch src/server.ts`) |
| `bun run start` | Run server without watch mode |
| `bun run typecheck` | Strict TypeScript check (`tsc --noEmit`) |
| `bun run test` / `bun test` | Integration test suite |

### Frontend (`frontend/`)

| Command | Action |
| --- | --- |
| `npm run dev` | Start Vite dev server |
| `npm run build` | Typecheck and build production bundle into `dist/` |
| `npm run preview` | Preview the production build locally |
| `npm run lint` | Run ESLint |
| `npm run typecheck` | Run TypeScript project check |

---

## 🧭 Frontend Routes

| URL | Page |
| --- | --- |
| `/` | Dashboard: API health, aggregate stats, architecture overview |
| `/students` | Student CRUD: create, inline edit, delete, URL-synced search (`?search=...`) |
| `/students/:studentId` | Student detail view with inline editing |

---

## 🤝 Contributing

Contributions are welcome and appreciated! Please read [CONTRIBUTING.md](CONTRIBUTING.md) and our [Code of Conduct](CODE_OF_CONDUCT.md) to get started.

- Fork the repo and create a feature branch
- Make your changes with tests
- Run `bun run typecheck && bun run test && bun run lint && bun run build`
- Open a pull request — CI runs automatically on every PR

## 🔒 Security

Found a security vulnerability? Please review [SECURITY.md](SECURITY.md) and report it privately rather than opening a public issue.

## ⭐ Support

If FastNextJS helps you build faster, consider giving the repository a star and sharing it with others!

## 📄 License

Distributed under the **MIT License**. See [LICENSE](LICENSE) for details.

Copyright © 2026 [Aderajew Aysheshim](https://github.com/Aderajew-Aysheshim).
