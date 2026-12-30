import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { authApi, authKeys } from "../../features/auth/api";
import { getErrorMessage } from "../../lib/errors";

export function ResetPasswordPage() {
  const queryClient = useQueryClient();
  const { token } = useSearch({ from: "/reset-password" });
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneMessage, setDoneMessage] = useState<string | null>(null);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    if (!token) return;
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await authApi.resetPassword({ token, password });
      queryClient.clear();
      queryClient.setQueryData(authKeys.me, null);
      setDoneMessage(result.message);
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
          <span className="eyebrow">New credentials</span>
          <h1>Choose a new password</h1>
          <p className="muted">This signs you out on all existing devices for your protection.</p>
        </div>

        {!token && (
          <div className="alert alert-error form-alert-gap" role="alert">
            <span>Reset token is missing. Please request a fresh password reset link.</span>
          </div>
        )}

        {error && (
          <div className="alert alert-error form-alert-gap" role="alert">
            <span>{error}</span>
          </div>
        )}

        {doneMessage ? (
          <div className="page-stack">
            <div className="alert alert-success">
              <span>{doneMessage}</span>
            </div>
            <Link to="/login" className="btn btn-primary">
              Sign in with new password
            </Link>
          </div>
        ) : (
          token && (
            <form className="student-form" onSubmit={(event) => void handleSubmit(event)}>
              <div className="field">
                <label htmlFor="reset-password">New password</label>
                <input
                  id="reset-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor="reset-confirm">Confirm new password</label>
                <input
                  id="reset-confirm"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={10}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                />
              </div>
              <button type="submit" className="btn btn-primary" disabled={isSubmitting}>
                {isSubmitting ? "Updating..." : "Update password"}
              </button>
            </form>
          )
        )}

        <div className="divider" />
        <div className="auth-footer-links">
          <Link to="/forgot-password" className="text-accent">
            Request another link
          </Link>
          <Link to="/login" className="muted">
            Sign in
          </Link>
        </div>
      </section>
    </div>
  );
}
