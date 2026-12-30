import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import { LoadingState } from "../../components/Feedback";
import { useAuth } from "../../features/auth/useAuth";
import { getErrorMessage } from "../../lib/errors";

export function LoginPage() {
  const { redirect } = useSearch({ from: "/login" });
  const navigate = useNavigate();
  const { login, user, isLoading: authLoading, logout } = useAuth();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [rememberMe, setRememberMe] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      await login({ email, password, rememberMe });
      await navigate({ to: redirect ?? "/" });
    } catch (err) {
      setError(getErrorMessage(err));
      setIsSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="auth-shell">
        <div className="card">
          <LoadingState label="Checking session..." />
        </div>
      </div>
    );
  }

  if (user) {
    return (
      <div className="auth-shell">
        <section className="card form-card page-stack">
          <span className="eyebrow">Already signed in</span>
          <h1>Welcome back, {user.name}</h1>
          <p className="muted">
            You are currently signed in as <strong>{user.email}</strong>.
          </p>
          <div className="form-actions">
            <Link to="/account" className="btn btn-primary">
              Open account settings
            </Link>
            <Link to="/" className="btn btn-secondary">
              Go to dashboard
            </Link>
            <button type="button" className="btn btn-ghost" onClick={() => void logout()}>
              Switch account
            </button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <section className="card form-card">
        <div className="section-heading compact">
          <span className="eyebrow">Secure authentication</span>
          <h1>Sign in to FastNextJS</h1>
          <p className="muted">Use an HttpOnly session cookie — never localStorage tokens.</p>
        </div>

        {error && (
          <div className="alert alert-error form-alert-gap" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form className="student-form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="field">
            <label htmlFor="login-email">Email</label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">Password</label>
            <input
              id="login-password"
              type="password"
              autoComplete="current-password"
              required
              placeholder="Your password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>Remember me for 30 days</span>
          </label>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? "Signing in..." : "Sign in"}
            </button>
            <Link to="/forgot-password" className="btn btn-ghost">
              Forgot password?
            </Link>
          </div>
        </form>

        <div className="divider" />

        <div className="auth-footer-links">
          <span className="muted">New to FastNextJS?</span>
          <Link
            to="/register"
            search={redirect ? { redirect } : {}}
            className="text-accent"
          >
            Create a free account
          </Link>
        </div>

        {import.meta.env.DEV && (
          <div className="demo-hint">
            <p className="muted small-text">Local development only — seeded demo admin account:</p>
            <button
              type="button"
              className="btn btn-sm btn-secondary"
              onClick={() => {
                setEmail("admin@fastnextjs.dev");
                setPassword("Admin12345!");
              }}
            >
              Autofill demo admin (admin@fastnextjs.dev)
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
