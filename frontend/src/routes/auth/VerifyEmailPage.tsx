import { useEffect, useState } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { authApi, authKeys } from "../../features/auth/api";
import { LoadingState } from "../../components/Feedback";
import { getErrorMessage } from "../../lib/errors";
import { useAuth } from "../../features/auth/useAuth";

export function VerifyEmailPage() {
  const { token } = useSearch({ from: "/verify-email" });
  const { user } = useAuth();
  const queryClient = useQueryClient();

  const [resendMessage, setResendMessage] = useState<string | null>(null);
  const [devToken, setDevToken] = useState<string | null>(null);
  const [resendError, setResendError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);

  const verifyQuery = useQuery({
    queryKey: ["auth", "verify-email", token ?? ""],
    queryFn: () => authApi.verifyEmail(token!),
    enabled: Boolean(token),
    retry: false,
    staleTime: Infinity,
  });

  useEffect(() => {
    if (verifyQuery.isSuccess) {
      void queryClient.invalidateQueries({ queryKey: authKeys.me });
    }
  }, [verifyQuery.isSuccess, queryClient]);

  const handleResend = async () => {
    setResendError(null);
    setResendMessage(null);
    setIsResending(true);
    try {
      const res = await authApi.resendVerification();
      setResendMessage(res.message);
      setDevToken(res.devVerificationToken ?? null);
    } catch (err) {
      setResendError(getErrorMessage(err));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="auth-shell">
      <section className="card form-card page-stack">
        <div>
          <span className="eyebrow">Email verification</span>
          <h1>Verify your email</h1>
        </div>

        {token ? (
          <>
            {verifyQuery.isLoading && <LoadingState label="Verifying your email..." />}
            {verifyQuery.isSuccess && (
              <>
                <div className="alert alert-success">
                  <span>{verifyQuery.data.message}</span>
                </div>
                <div className="form-actions">
                  <Link to="/account" className="btn btn-primary">
                    Go to account
                  </Link>
                  <Link to="/" className="btn btn-secondary">
                    Dashboard
                  </Link>
                </div>
              </>
            )}
            {verifyQuery.isError && (
              <div className="alert alert-error">
                <span>{getErrorMessage(verifyQuery.error)}</span>
              </div>
            )}
          </>
        ) : (
          <p className="muted">
            Open the verification link from your email, or paste the token below to verify.
          </p>
        )}

        <div className="divider" />
        <div className="page-stack">
          <h3>Need a verification link?</h3>
          {!user ? (
            <p className="muted small-text">
              <Link to="/login" className="text-accent">
                Sign in
              </Link>{" "}
              to request a new verification link, or{" "}
              <Link to="/register" className="text-accent">
                create an account
              </Link>
              .
            </p>
          ) : user.emailVerified ? (
            <p className="text-success small-text">Your email ({user.email}) is already verified.</p>
          ) : (
            <div className="form-actions">
              <button
                type="button"
                className="btn btn-secondary"
                disabled={isResending}
                onClick={() => void handleResend()}
              >
                {isResending ? "Sending..." : "Resend verification email"}
              </button>
            </div>
          )}

          {resendMessage && (
            <div className="alert alert-success">
              <span>{resendMessage}</span>
            </div>
          )}
          {resendError && (
            <div className="alert alert-error">
              <span>{resendError}</span>
            </div>
          )}
          {devToken && (
            <Link to="/verify-email" search={{ token: devToken }} className="btn btn-sm btn-primary">
              Use dev verification token now
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
