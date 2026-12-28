import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate, useSearch } from "@tanstack/react-router";
import type { AuthResult } from "../../../../shared/types/index";
import { useAuth } from "../../features/auth/useAuth";
import { getErrorMessage, getFieldError } from "../../lib/errors";
import { ApiError } from "../../lib/api";

export function RegisterPage() {
  const { redirect } = useSearch({ from: "/register" });
  const navigate = useNavigate();
  const { register } = useAuth();

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<
    { field: string; message: string }[] | undefined
  >();
  const [created, setCreated] = useState<AuthResult | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setFieldErrors(undefined);
    setIsSubmitting(true);
    try {
      const result = await register({ name, email, password });
      setCreated(result);
    } catch (err) {
      setError(getErrorMessage(err));
      if (err instanceof ApiError) setFieldErrors(err.errors);
    } finally {
      setIsSubmitting(false);
    }
  };

  if (created) {
    return (
      <div className="auth-shell">
        <section className="card form-card page-stack">
          <span className="eyebrow">Account created</span>
          <h1>Welcome, {created.user.name}!</h1>
          <p className="muted">
            Your account <strong>{created.user.email}</strong> is active and you are signed in.
          </p>
          {created.devVerificationToken ? (
            <div className="alert alert-success">
              <div>
                <strong>Dev shortcut: verify your email now</strong>
                <p>
                  Email verification is enabled. In development we generate the verification token
                  for you so you can test the flow without SMTP.
                </p>
              </div>
            </div>
          ) : (
            <div className="alert alert-success">
              <span>Check your inbox for a verification link to confirm your email address.</span>
            </div>
          )}
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => void navigate({ to: redirect ?? "/account" })}
            >
              Continue
            </button>
            {created.devVerificationToken && (
              <Link
                to="/verify-email"
                search={{ token: created.devVerificationToken }}
                className="btn btn-secondary"
              >
                Verify email address
              </Link>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="auth-shell">
      <section className="card form-card">
        <div className="section-heading compact">
          <span className="eyebrow">Get started</span>
          <h1>Create your account</h1>
          <p className="muted">Argon2id password hashing, revocable sessions, email verification.</p>
        </div>

        {error && (
          <div className="alert alert-error form-alert-gap" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form className="student-form" onSubmit={(event) => void handleSubmit(event)}>
          <div className="field">
            <label htmlFor="reg-name">Full name</label>
            <input
              id="reg-name"
              type="text"
              autoComplete="name"
              required
              minLength={2}
              placeholder="Jane Doe"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            {getFieldError(fieldErrors, "name") && (
              <span className="field-error">{getFieldError(fieldErrors, "name")}</span>
            )}
          </div>
          <div className="field">
            <label htmlFor="reg-email">Email</label>
            <input
              id="reg-email"
              type="email"
              autoComplete="email"
              required
              placeholder="you@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            {getFieldError(fieldErrors, "email") && (
              <span className="field-error">{getFieldError(fieldErrors, "email")}</span>
            )}
          </div>
          <div className="field">
            <label htmlFor="reg-password">Password</label>
            <input
              id="reg-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              placeholder="At least 10 characters, letters and numbers"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            {getFieldError(fieldErrors, "password") ? (
              <span className="field-error">{getFieldError(fieldErrors, "password")}</span>
            ) : (
              <small className="muted">Minimum 10 characters with letters and numbers.</small>
            )}
          </div>
          <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
            {isSubmitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <div className="divider" />

        <div className="auth-footer-links">
          <span className="muted">Already have an account?</span>
          <Link to="/login" search={redirect ? { redirect } : {}} className="text-accent">
            Sign in
          </Link>
        </div>
      </section>
    </div>
  );
}
