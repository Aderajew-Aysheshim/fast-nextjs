# Tutorial: Add a full-stack feature

We will build **Bookmarks** — a persistent, per-user feature with:

- Shared TypeScript types imported by both backend and frontend
- Zod request validation
- SQLite persistence using the built-in `bun:sqlite` connection
- Cookie + Bearer authentication (`requireAuth`), owner-only authorization, and CSRF protection
- An optional Pro-only gate (`requirePlan("pro")`)
- OpenAPI documentation entries
- TanStack Query hooks and a TanStack Router page
- Integration tests

The example shows the exact conventions used by `notes`, `auth`, and `billing`.

---

## 1. Shared types

Create `shared/types/bookmark.ts`:

```ts
export interface Bookmark {
  id: string;
  userId: string;
  title: string;
  url: string;
  createdAt: string;
}

export interface CreateBookmarkInput {
  title: string;
  url: string;
}

export interface BookmarksListResponse {
  bookmarks: Bookmark[];
}
```

Export them from `shared/types/index.ts` (append):

```ts
export type {
  Bookmark,
  BookmarksListResponse,
  CreateBookmarkInput,
} from "./bookmark";
```

Because backend `tsconfig.json` and frontend `tsconfig.app.json` both include `../shared`, importing from `../../shared/types/index` works on both sides without a build step.

---

## 2. Backend module

Create folder `backend/src/modules/bookmarks/` with three files.

### `bookmarks.schema.ts`

```ts
import { z } from "zod";

export const createBookmarkSchema = z.object({
  title: z.string().trim().min(1).max(120),
  url: z.string().trim().url().max(2048),
});
```

### `bookmarks.service.ts`

Use `getAuthDb()` from `../../auth/db` to get the shared `bun:sqlite` `Database` instance (it already handles WAL mode, `DATABASE_PATH`, and migrations). Create feature tables lazily on first use, just like `notes.service.ts`:

```ts
import { randomUUID } from "node:crypto";
import { getAuthDb } from "../../auth/db";
import { HttpError } from "../../utils/http-error";
import type { Bookmark } from "../../../../shared/types/index";

interface BookmarkRow {
  id: string;
  user_id: string;
  title: string;
  url: string;
  created_at: string;
}

let tableReady = false;

const ensureTable = () => {
  if (tableReady) return;
  const db = getAuthDb();
  db.run(`
    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      created_at TEXT NOT NULL
    )
  `);
  db.run(`CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_id, created_at DESC)`);
  tableReady = true;
};

const toBookmark = (row: BookmarkRow): Bookmark => ({
  id: row.id,
  userId: row.user_id,
  title: row.title,
  url: row.url,
  createdAt: row.created_at,
});

export const listBookmarksForUser = (userId: string): Bookmark[] => {
  ensureTable();
  const rows = getAuthDb()
    .query("SELECT * FROM bookmarks WHERE user_id = ? ORDER BY created_at DESC")
    .all(userId) as BookmarkRow[];
  return rows.map(toBookmark);
};

export const createBookmarkForUser = (userId: string, input: { title: string; url: string }): Bookmark => {
  ensureTable();
  const row: BookmarkRow = {
    id: randomUUID(),
    user_id: userId,
    title: input.title,
    url: input.url,
    created_at: new Date().toISOString(),
  };
  getAuthDb()
    .query("INSERT INTO bookmarks (id, user_id, title, url, created_at) VALUES (?, ?, ?, ?, ?)")
    .run(row.id, row.user_id, row.title, row.url, row.created_at);
  return toBookmark(row);
};

export const deleteBookmarkForUser = (userId: string, id: string): void => {
  ensureTable();
  const result = getAuthDb()
    .query("DELETE FROM bookmarks WHERE id = ? AND user_id = ?")
    .run(id, userId);
  if (result.changes === 0) {
    throw new HttpError(404, "Bookmark not found");
  }
};
```

Notice:
- **Never trust a client-supplied `userId`** — always take it from `req.authUser.id` (populated by `attachAuth` / `requireAuth`).
- Scope `SELECT`/`DELETE` by `user_id` in SQL so one user can never read or delete another user's rows (`404`, not `403`, avoids leaking existence).

### `bookmarks.routes.ts`

Look at `backend/src/modules/notes/notes.routes.ts` for how `req.authUser` is used (authenticated user is attached to `req.authUser` by `attachAuth`/`requireAuth`). Following the same pattern:

```ts
import { Router } from "express";
import type { Request, Response } from "express";
import type { ApiSuccess, Bookmark, BookmarksListResponse } from "../../../../shared/types/index";
import { requireAuth, requirePlan } from "../../auth/middleware";
import { validateBody } from "../../middlewares/validate";
import { createBookmarkSchema } from "./bookmarks.schema";
import {
  createBookmarkForUser,
  deleteBookmarkForUser,
  listBookmarksForUser,
} from "./bookmarks.service";

const router = Router();

const getUserId = (req: Request): string => {
  if (!req.authUser) throw new Error("Authenticated user missing on request");
  return req.authUser.id;
};

router.use(requireAuth);

router.get("/", (req: Request, res: Response) => {
  const body: ApiSuccess<BookmarksListResponse> = {
    success: true,
    data: { bookmarks: listBookmarksForUser(getUserId(req)) },
  };
  res.json(body);
});

router.post(
  "/",
  validateBody(createBookmarkSchema),
  (req: Request, res: Response) => {
    const bookmark: Bookmark = createBookmarkForUser(getUserId(req), req.body);
    res.status(201).json({ success: true, data: bookmark });
  },
);

router.get("/pro-export", requirePlan("pro"), (_req: Request, res: Response) => {
  res.json({ success: true, data: { message: "Pro feature unlocked" } });
});

router.delete("/:id", (req: Request, res: Response) => {
  const id = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  if (!id) {
    res.status(400).json({ success: false, message: "Bookmark id is required" });
    return;
  }
  deleteBookmarkForUser(getUserId(req), id);
  res.status(204).end();
});

export default router;
```

Notes on middleware order:
- `router.use(requireAuth)` protects everything below it.
- `validateBody` replaces `req.body` with validated data (`z.infer` matches `CreateBookmarkInput`).
- `requirePlan("pro")` lets users with `plan === "pro"` (and `role === "admin"`) pass; others get `403`.
- Routes with fixed paths (like `/pro-export` or Notes' `/export`) must be declared before `/:id` routes.

### Mount the router and document it in OpenAPI

In `backend/src/app.ts`:
1. Import at top: `import bookmarksRouter from "./modules/bookmarks/bookmarks.routes";`
2. Add `"/api/bookmarks"` to the `endpoints` array inside `app.get("/", ...)`.
3. Mount after `app.use("/api", csrfProtection)` and `app.use(attachAuth)` (alongside `notesRouter`):
   ```ts
   app.use("/api/bookmarks", bookmarksRouter);
   ```
   Mounting inside the `/api` section automatically gives your routes API rate limiting, CSRF protection for cookie writes, and session attachment.

In `backend/src/openapi.ts`, add `"/api/bookmarks"` and `"/api/bookmarks/{id}"` entries under `paths` (and schemas under `components.schemas`) following the existing `/api/notes` definitions — see `backend/src/openapi.ts` around the `Notes` tag and copy the structure.

---

## 3. Frontend feature

### `frontend/src/features/bookmarks/api.ts`

`apiRequest` in `../../lib/api` automatically:
- prefixes `VITE_API_URL` (or same-origin in dev via the Vite proxy)
- sends cookies (`credentials: "include"`)
- adds `X-Requested-With: XMLHttpRequest` for CSRF safety
- attaches `Authorization: Bearer` if a token is stored, and throws `ApiError` on non-2xx.

```ts
import type { Bookmark, BookmarksListResponse, CreateBookmarkInput } from "../../../../shared/types/index";
import { apiRequest } from "../../lib/api";

export const bookmarkKeys = {
  all: ["bookmarks"] as const,
  list: () => [...bookmarkKeys.all, "list"] as const,
};

export const bookmarksApi = {
  list: () => apiRequest<BookmarksListResponse>("/api/bookmarks"),
  create: (input: CreateBookmarkInput) =>
    apiRequest<Bookmark>("/api/bookmarks", { method: "POST", body: input }),
  remove: (id: string) =>
    apiRequest<void>(`/api/bookmarks/${encodeURIComponent(id)}`, { method: "DELETE" }),
};
```

### `frontend/src/features/bookmarks/hooks.ts`

```ts
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateBookmarkInput } from "../../../../shared/types/index";
import { bookmarkKeys, bookmarksApi } from "./api";

export const useBookmarks = (enabled = true) =>
  useQuery({
    queryKey: bookmarkKeys.list(),
    queryFn: () => bookmarksApi.list(),
    enabled,
  });

export const useCreateBookmark = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateBookmarkInput) => bookmarksApi.create(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookmarkKeys.all });
    },
  });
};

export const useDeleteBookmark = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => bookmarksApi.remove(id),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: bookmarkKeys.all });
    },
  });
};
```

### Page component and route file (separate them!)

Fast Refresh lint rule `react-refresh/only-export-components` requires **route files to export only route objects** and **page files to export only components**. Never define a component and a `createRoute` export in the same file.

Create `frontend/src/routes/bookmarks/BookmarksPage.tsx`:

```tsx
import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useAuth } from "../../features/auth/useAuth";
import {
  useBookmarks,
  useCreateBookmark,
  useDeleteBookmark,
} from "../../features/bookmarks/hooks";
import { getErrorMessage } from "../../lib/errors";

export function BookmarksPage() {
  const { user, isLoading } = useAuth();
  const bookmarksQuery = useBookmarks(Boolean(user));
  const createMutation = useCreateBookmark();
  const deleteMutation = useDeleteBookmark();
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    try {
      await createMutation.mutateAsync({ title, url });
      setTitle("");
      setUrl("");
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (isLoading) return <p className="muted">Loading...</p>;
  if (!user) {
    return (
      <div className="card form-card">
        <h1>Bookmarks</h1>
        <p className="muted">Please sign in to manage your bookmarks.</p>
        <Link to="/login" search={{ redirect: "/bookmarks" }} className="btn btn-primary">
          Sign in
        </Link>
      </div>
    );
  }

  return (
    <div className="page-stack">
      <section className="card form-card">
        <h1>Bookmarks</h1>
        {error && <div className="alert alert-error">{error}</div>}
        <form className="student-form" onSubmit={(e) => void onSubmit(e)}>
          <div className="field">
            <label htmlFor="bm-title">Title</label>
            <input id="bm-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="field">
            <label htmlFor="bm-url">URL</label>
            <input id="bm-url" type="url" value={url} onChange={(e) => setUrl(e.target.value)} required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={createMutation.isPending}>
            Save bookmark
          </button>
        </form>
      </section>

      <section className="card form-card">
        {bookmarksQuery.isLoading ? (
          <p className="muted">Loading bookmarks...</p>
        ) : (
          <ul>
            {(bookmarksQuery.data?.bookmarks ?? []).map((bm) => (
              <li key={bm.id}>
                <a href={bm.url} target="_blank" rel="noreferrer">{bm.title}</a>{" "}
                <button
                  type="button"
                  className="btn btn-sm btn-danger"
                  onClick={() => deleteMutation.mutate(bm.id)}
                >
                  Delete
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
```

Create the route-only file `frontend/src/routes/bookmarks.tsx`:

```tsx
import { createRoute } from "@tanstack/react-router";
import { rootRoute } from "./__root";
import { BookmarksPage } from "./bookmarks/BookmarksPage";

export const bookmarksRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: "/bookmarks",
  component: BookmarksPage,
});
```

If your page reads URL query parameters (like `notes.tsx` does), add `validateSearch` — see `frontend/src/routes/notes.tsx`.

Register in `frontend/src/router.tsx`:
1. `import { bookmarksRoute } from "./routes/bookmarks";`
2. Add `bookmarksRoute` to `rootRoute.addChildren([...])` right next to `notesRoute` (the existing `as const` children array powers type-safe `to="/bookmarks"` links automatically).

Optional navbar link in `frontend/src/components/Layout.tsx` inside `.nav-links`:

```tsx
<Link to="/bookmarks" activeProps={{ className: "nav-link active" }} className="nav-link">
  Bookmarks
</Link>
```

---

## 4. Integration tests

Create `backend/tests/bookmarks.test.ts`. Tests run with `bun:test`; `backend/tests/setup.ts` is preloaded via `bunfig.toml` and sets `DATABASE_PATH=":memory:"`, relaxed rate limits, and `COOKIE_SECURE=false`.

Important: test files share one in-memory DB when `bun test` runs the whole folder — always generate unique emails (`Date.now()` + `Math.random()`) and promote admins directly in SQL (`getAuthDb().query("UPDATE users SET role = 'admin' WHERE id = ?")`) instead of assuming `ADMIN_EMAILS` is exclusive to your file.

```ts
import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import type { Server } from "node:http";
import type { ApiSuccess, AuthResult, Bookmark, BookmarksListResponse } from "../../shared/types/index";
import { app } from "../src/app";

let server: Server;
let baseUrl = "";
let token = "";

beforeAll(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  const address = server.address();
  if (address && typeof address === "object") {
    baseUrl = `http://127.0.0.1:${address.port}`;
  }
  const res = await fetch(`${baseUrl}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      name: "Bookmark Tester",
      email: `bookmarks-${Date.now()}@example.com`,
      password: "BookmarkPass123!",
    }),
  });
  token = ((await res.json()) as ApiSuccess<AuthResult>).data.token;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

const apiFetch = (path: string, method = "GET", body?: unknown, authToken?: string) =>
  fetch(`${baseUrl}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });

describe("bookmarks", () => {
  it("requires authentication", async () => {
    expect((await apiFetch("/api/bookmarks")).status).toBe(401);
  });

  it("creates, lists, validates, and deletes only own bookmarks", async () => {
    expect((await apiFetch("/api/bookmarks", "POST", { title: "", url: "not-a-url" }, token)).status).toBe(400);

    const created = await apiFetch("/api/bookmarks", "POST", { title: "Bun", url: "https://bun.sh" }, token);
    expect(created.status).toBe(201);
    const bookmark = ((await created.json()) as ApiSuccess<Bookmark>).data;

    const list = await apiFetch("/api/bookmarks", "GET", undefined, token);
    const listBody = (await list.json()) as ApiSuccess<BookmarksListResponse>;
    expect(listBody.data.bookmarks.some((b) => b.id === bookmark.id)).toBe(true);

    // Second user cannot delete someone else's bookmark
    const otherRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Other User",
        email: `bookmarks-other-${Date.now()}@example.com`,
        password: "OtherPass123!",
      }),
    });
    const otherToken = ((await otherRes.json()) as ApiSuccess<AuthResult>).data.token;
    expect((await apiFetch(`/api/bookmarks/${bookmark.id}`, "DELETE", undefined, otherToken)).status).toBe(404);
    expect((await apiFetch(`/api/bookmarks/${bookmark.id}`, "DELETE", undefined, token)).status).toBe(204);
  });
});
```

---

## 5. Verify everything

```bash
cd backend && bun run typecheck && bun test && cd ..
cd frontend && npm run lint && npm run build && cd ..
```

If both pass, your feature follows the starter's types, security, and lint rules end to end. Add your endpoints to `backend/src/openapi.ts` so they also appear at `/docs`.
