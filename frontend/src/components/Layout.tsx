import type { ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useHealth } from "../features/health/api";
import { useAuth } from "../features/auth/useAuth";
import { getInitials } from "../features/auth/utils";

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { data, isError, isLoading } = useHealth();
  const online = Boolean(data) && !isError;
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <Link to="/" className="brand">
            <span className="brand-mark">FN</span>
            <span>
              <strong>FastNextJS</strong>
              <small>Secure Full-Stack Starter</small>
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
            <Link
              to="/notes"
              search={{}}
              activeProps={{ className: "nav-link active" }}
              className="nav-link"
            >
              Pro Notes
            </Link>
            <a href="/docs" target="_blank" rel="noreferrer" className="nav-link">
              API Docs
            </a>
            <a
              href="https://github.com/Aderajew-Aysheshim/fast-nextjs"
              target="_blank"
              rel="noreferrer"
              className="nav-link"
            >
              GitHub
            </a>
          </nav>

          <div className="topbar-actions">
            <div
              className={`status-pill ${online ? "status-online" : isLoading ? "status-checking" : "status-offline"}`}
              title={data ? data.message : "Backend unreachable on http://localhost:3000"}
            >
              <span className="status-dot" />
              {isLoading ? "Checking..." : online ? "API online" : "API offline"}
            </div>

            {user ? (
              <div className="auth-actions">
                <Link to="/account" className="user-chip" title="Account settings">
                  <span className="avatar-sm">{getInitials(user.name)}</span>
                  <span>{user.name.split(" ")[0]}</span>
                  {user.role === "admin" && <span className="badge">Admin</span>}
                </Link>
                <button
                  type="button"
                  className="btn btn-sm btn-ghost"
                  onClick={() => {
                    void logout().then(() => navigate({ to: "/" }));
                  }}
                >
                  Sign out
                </button>
              </div>
            ) : (
              <div className="auth-actions">
                <Link to="/login" search={{}} className="btn btn-sm btn-ghost">
                  Sign in
                </Link>
                <Link to="/register" search={{}} className="btn btn-sm btn-primary">
                  Get started
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="main-content">{children}</main>

      <footer className="footer">
        Argon2id Auth &middot; HttpOnly Sessions &middot; Helmet + Rate Limits &middot; Bun, Express 5, React 19 &amp; TanStack
      </footer>
    </div>
  );
}
