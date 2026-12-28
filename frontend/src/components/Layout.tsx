import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { useHealth } from "../features/health/api";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { data, isError, isLoading } = useHealth();
  const online = Boolean(data) && !isError;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">TS</span>
            <span>
              <strong>FastNextJS</strong>
              <small>Full-Stack Starter</small>
            </span>
          </Link>

          <nav className="nav-links" aria-label="Main navigation">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              activeProps={{ className: "nav-link active" }}
              className="nav-link"
            >
              Dashboard
            </Link>
            <Link
              to="/students"
              activeProps={{ className: "nav-link active" }}
              className="nav-link"
            >
              Students
            </Link>
          </nav>

          <div
            className={`status-pill ${online ? "status-online" : isLoading ? "status-checking" : "status-offline"}`}
            title={data ? data.message : "Backend unreachable on http://localhost:3000"}
          >
            <span className="status-dot" />
            {isLoading ? "Checking API..." : online ? "API online" : "API offline"}
          </div>
        </div>
      </header>

      <main className="main-content">{children}</main>

      <footer className="footer">
        Bun + Express 5 &middot; React 19 &middot; TanStack Router &amp; Query &middot; Shared TypeScript
      </footer>
    </div>
  );
}
