import { Link } from "@tanstack/react-router";
import { useHealth } from "../features/health/api";
import { useStudents } from "../features/students/hooks";
import { useAuth } from "../features/auth/useAuth";

const stackItems = [
  {
    title: "Argon2id Auth & HttpOnly Sessions",
    detail:
      "Memory-hard password hashing, 256-bit opaque tokens stored as SHA-256 hashes in SQLite, immediate revocation, sliding expiry and token rotation.",
  },
  {
    title: "Defense-in-Depth Security",
    detail:
      "Helmet CSP headers, strict CORS allowlist, Origin + X-Requested-With CSRF checks, proxy-safe rate limits, lockout-free brute-force protection and audit logs.",
  },
  {
    title: "Email Verification & Recovery",
    detail:
      "Single-use hashed tokens for email verification and password reset, constant-time login checks that block user enumeration, Resend-ready mailer.",
  },
  {
    title: "Roles & Paid Plans Built In",
    detail:
      "user/admin roles and free/pro plans with requireRole() and requirePlan() guards plus an admin panel — ready to connect Stripe webhooks.",
  },
  {
    title: "FastAPI-Style Interactive Docs",
    detail: "Swagger UI at /docs with one-click Bearer token Authorize and a full OpenAPI 3 spec at /openapi.json.",
  },
  {
    title: "End-to-End Type Safety",
    detail:
      "Bun + Express 5 API, Zod schemas, React 19, TanStack Router & Query, and shared TypeScript contracts across the whole stack.",
  },
];

export function DashboardPage() {
  const health = useHealth();
  const students = useStudents();
  const { user } = useAuth();

  const count = students.data?.length ?? 0;
  const avgAge =
    students.data && students.data.length > 0
      ? (
          students.data.reduce((sum, student) => sum + student.age, 0) /
          students.data.length
        ).toFixed(1)
      : "—";
  const majors = students.data
    ? new Set(students.data.map((student) => student.major)).size
    : 0;

  const isOnline = health.isSuccess;

  return (
    <div className="page-stack">
      <section className="hero-card">
        <div className="hero-copy">
          <span className="eyebrow">Secure Full-Stack TypeScript Starter</span>
          <h1>Launch and monetize your SaaS faster.</h1>
          <p>
            Production-grade auth, security hardening, database-backed sessions, roles, subscription
            plans and interactive API docs — ready to customize and ship on day one.
          </p>
          <div className="hero-actions">
            {user ? (
              <Link to="/account" className="btn btn-primary">
                Account &amp; security
              </Link>
            ) : (
              <Link to="/register" search={{}} className="btn btn-primary">
                Create free account
              </Link>
            )}
            <Link to="/students" className="btn btn-secondary">
              Manage students
            </Link>
            <a href="/docs" target="_blank" rel="noreferrer" className="btn btn-secondary">
              Interactive API Docs
            </a>
          </div>
        </div>
        <div className="code-card" aria-label="Auth guards preview">
          <div className="code-card-header">Protect any route in one line</div>
          <pre>{`// Authentication + database session check
router.post("/", requireAuth, createHandler);

// Role-based access (RBAC)
app.use("/api/admin", requireRole("admin"), adminRouter);

// Monetization: paid plan gate
router.get("/export", requirePlan("pro"), exportCsv);

// User model (shared/types/auth.ts)
// { role: "user" | "admin", plan: "free" | "pro",
//   emailVerified: boolean, ... }`}</pre>
        </div>
      </section>

      <section className="stats-grid">
        <div className="card stat-card">
          <span className="muted">Backend status</span>
          <strong className={isOnline ? "text-success" : "text-danger"}>
            {health.isLoading ? "Checking..." : isOnline ? "Online" : "Offline"}
          </strong>
          <small className="muted">
            {isOnline
              ? `Uptime ${Math.round(health.data.uptime)}s`
              : "Run `bun run dev` in backend/"}
          </small>
        </div>
        <div className="card stat-card">
          <span className="muted">Signed in as</span>
          <strong style={{ fontSize: "1.05rem" }}>
            {user ? user.email : "Guest (public)"}
          </strong>
          <small className="muted">
            {user ? `${user.role} · ${user.plan} plan` : "Sign in to create or edit"}
          </small>
        </div>
        <div className="card stat-card">
          <span className="muted">Total students</span>
          <strong>{students.isLoading ? "..." : count}</strong>
          <small className="muted">Public GET /api/students</small>
        </div>
        <div className="card stat-card">
          <span className="muted">Average age</span>
          <strong>{students.isLoading ? "..." : avgAge}</strong>
          <small className="muted">{majors} majors represented</small>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <h2>Security &amp; monetization built in</h2>
          <p className="muted">Everything wired end to end, tested, and documented.</p>
        </div>
        <div className="feature-grid">
          {stackItems.map((item) => (
            <article key={item.title} className="card feature-card">
              <h3>{item.title}</h3>
              <p className="muted">{item.detail}</p>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
