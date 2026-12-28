import { useState } from "react";
import type { FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import type { ForgotPasswordResponse } from "../../../../shared/types/index";
import { authApi } from "../../features/auth/api";
import { getErrorMessage } from "../../lib/errors";

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ForgotPasswordResponse | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setIsSubmitting(true);
    try {
      const response = await authApi.forgotPassword(email);
      setResult(response);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="card form-card">
        <div className="section-heading compact">
          <span className="eyebrow">Account recovery</span>
          <h1>Reset your password</h1>
          <p className="muted">
            For your security, we never reveal whether an email address is registered.
          </p>
        </div>

        {error && (
          <div className="alert alert-error form-alert-gap" role="alert">
            <span>{error}</span>
          </div>
        )}

        {result ? (
          <div className="page-stack">
            <div className="alert alert-success">
              <span>{result.message}</span>
            </div>
            {result.devResetToken && (
              <div className="demo-hint">
                <p className="muted small-text">
                  Development mode: use your reset token below (30-minute expiry, single use).
                </p>
                <Link
                  to="/reset-password"
                  search={{ token: result.devResetToken }}
                  className="btn btn-primary btn-sm"
                >
                  Continue to new password
                </Link>
              </div>
            )}
          </div>
        ) : (
          <form className="student-form" onSubmit={(event) => void handleSubmit(event)}>
            <div className="field">
              <label htmlFor="forgot-email">Email address</label>
              <input
                id="forgot-email"
                type="email"
                autoComplete="email"
                required
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
              {isSubmitting ? "Sending..." : "Send reset link"}
            </button>
          </form>
        )}

        <div className="divider" />
        <div className="auth-footer-links">
          <Link to="/login" className="text-accent">
            Back to sign in
          </Link>
        </div>
      </section>
    </div>
  );
}
