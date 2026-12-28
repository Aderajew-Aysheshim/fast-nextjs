import { Link } from "@tanstack/react-router";
import { useHealth } from "../features/health/api";
import { useStudents } from "../features/students/hooks";

const stackItems = [
  {
    title: "Bun + Express 5",
    detail: "Modular routes, controllers, services, Zod validation and error middleware.",
  },
  {
    title: "Shared Types",
    detail: "Student and API response contracts live in /shared/types and are imported by both apps.",
  },
  {
    title: "TanStack Router",
    detail: "Type-safe routes with URL search params, preloading and custom 404 handling.",
  },
  {
    title: "TanStack Query",
    detail: "Server-state caching, background refetching and automatic cache invalidation.",
  },
];

export function DashboardPage() {
  const health = useHealth();
  const students = useStudents();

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
          <span className="eyebrow">Full-Stack TypeScript Boilerplate</span>
          <h1>Build faster with end-to-end type safety.</h1>
          <p>
            A production-ready foundation pairing a Bun &amp; Express API with React,
            TanStack Router, TanStack Query and shared TypeScript contracts.
          </p>
          <div className="hero-actions">
            <Link to="/students" className="btn btn-primary">
              Manage students
            </Link>
            <a href="http://localhost:3000/health" target="_blank" rel="noreferrer" className="btn btn-secondary">
              Open API health
            </a>
          </div>
        </div>
        <div className="code-card" aria-label="Shared types preview">
          <div className="code-card-header">shared/types/student.ts</div>
          <pre>{`export interface Student {
  id: number;
  name: string;
  email: string;
  age: number;
  major: string;
  createdAt: string;
  updatedAt: string;
}`}</pre>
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
          <span className="muted">Total students</span>
          <strong>{students.isLoading ? "..." : count}</strong>
          <small className="muted">Live from /api/students</small>
        </div>
        <div className="card stat-card">
          <span className="muted">Majors represented</span>
          <strong>{students.isLoading ? "..." : majors}</strong>
          <small className="muted">Across active students</small>
        </div>
        <div className="card stat-card">
          <span className="muted">Average age</span>
          <strong>{students.isLoading ? "..." : avgAge}</strong>
          <small className="muted">Years</small>
        </div>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <h2>What&apos;s included</h2>
          <p className="muted">Every promised feature is wired end to end.</p>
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
