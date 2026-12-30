import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { PublicUser } from "../../../../shared/types/index";
import { adminApi, adminKeys, authApi, authKeys } from "../../features/auth/api";
import { notesKeys } from "../../features/notes/api";
import { formatDeviceLabel, getInitials } from "../../features/auth/utils";
import { useAuth } from "../../features/auth/useAuth";
import { ErrorBanner, LoadingState } from "../../components/Feedback";
import { getErrorMessage } from "../../lib/errors";

const dateTimeFormat = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
});

function ProfileSection({ user }: { user: PublicUser }) {
  const { updateCurrentUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    setIsBusy(true);
    try {
      const res = await authApi.updateProfile({ name });
      updateCurrentUser(res.user);
      setMessage("Profile updated.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="card form-card">
      <div className="section-heading compact">
        <h2>Profile</h2>
        <p className="muted">Update your display name and account details.</p>
      </div>
      {error && <div className="alert alert-error form-alert-gap" role="alert"><span>{error}</span></div>}
      {message && <div className="alert alert-success form-alert-gap" role="status"><span>{message}</span></div>}
      <form className="student-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="profile-name">Full name</label>
            <input
              id="profile-name"
              type="text"
              value={name}
              required
              minLength={2}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="profile-email">Email address</label>
            <input id="profile-email" type="email" value={user.email} disabled />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={isBusy}>
            {isBusy ? "Saving..." : "Save profile"}
          </button>
        </div>
      </form>
    </section>
  );
}

function ChangePasswordSection() {
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setMessage(null);
    if (newPassword !== confirmPassword) {
      setError("New passwords do not match.");
      return;
    }
    setIsBusy(true);
    try {
      const res = await authApi.changePassword({ currentPassword, newPassword });
      setMessage(res.message);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setIsBusy(false);
    }
  };

  return (
    <section className="card form-card">
      <div className="section-heading compact">
        <h2>Change password</h2>
        <p className="muted">Rotates your session token and signs out every other device.</p>
      </div>
      {error && <div className="alert alert-error form-alert-gap"><span>{error}</span></div>}
      {message && <div className="alert alert-success form-alert-gap"><span>{message}</span></div>}
      <form className="student-form" onSubmit={(event) => void handleSubmit(event)}>
        <div className="form-grid">
          <div className="field">
            <label htmlFor="current-password">Current password</label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="new-password">New password (10+ characters)</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="confirm-new-password">Confirm new password</label>
            <input
              id="confirm-new-password"
              type="password"
              autoComplete="new-password"
              required
              minLength={10}
              maxLength={128}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>
        </div>
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={isBusy}>
            {isBusy ? "Updating..." : "Update password"}
          </button>
        </div>
      </form>
    </section>
  );
}

function SessionsSection() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { logout } = useAuth();
  const [actionError, setActionError] = useState<string | null>(null);

  const sessionsQuery = useQuery({
    queryKey: authKeys.sessions,
    queryFn: authApi.listSessions,
  });

  const revokeMutation = useMutation({
    mutationFn: authApi.revokeSession,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authKeys.sessions });
      void queryClient.invalidateQueries({ queryKey: authKeys.me });
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  const handleLogoutAll = async () => {
    try {
      await authApi.logoutAll();
      await logout();
      await navigate({ to: "/login" });
    } catch (err) {
      setActionError(getErrorMessage(err));
    }
  };

  return (
    <section className="card form-card">
      <div className="section-heading compact list-header">
        <div>
          <h2>Active sessions</h2>
          <p className="muted">Revoke access for lost devices or sign out everywhere.</p>
        </div>
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => void handleLogoutAll()}>
          Sign out all devices
        </button>
      </div>

      {actionError && <div className="alert alert-error form-alert-gap" role="alert"><span>{actionError}</span></div>}

      {sessionsQuery.isLoading ? (
        <LoadingState label="Loading sessions..." />
      ) : sessionsQuery.isError ? (
        <ErrorBanner message={getErrorMessage(sessionsQuery.error)} />
      ) : (
        <div className="sessions-list">
          {(sessionsQuery.data ?? []).map((session) => (
            <div key={session.id} className="session-card">
              <div>
                <div className="strong">
                  {formatDeviceLabel(session.userAgent)}{" "}
                  {session.current && <span className="badge">This device</span>}
                </div>
                <p className="muted small-text">
                  IP {session.ip ?? "unknown"} &middot; Last active{" "}
                  {dateTimeFormat.format(new Date(session.lastUsedAt))} &middot; Expires{" "}
                  {dateTimeFormat.format(new Date(session.expiresAt))}
                </p>
              </div>
              <button
                type="button"
                className="btn btn-sm btn-danger"
                disabled={revokeMutation.isPending}
                aria-label={`Revoke ${formatDeviceLabel(session.userAgent)} session`}
                onClick={() => revokeMutation.mutate(session.id)}
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

function AdminSection({ currentUser }: { currentUser: PublicUser }) {
  const queryClient = useQueryClient();
  const [actionError, setActionError] = useState<string | null>(null);
  const usersQuery = useQuery({
    queryKey: adminKeys.users,
    queryFn: adminApi.listUsers,
  });

  const updateMutation = useMutation({
    mutationFn: ({ userId, input }: { userId: string; input: Parameters<typeof adminApi.updateUser>[1] }) =>
      adminApi.updateUser(userId, input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.users });
      void queryClient.invalidateQueries({ queryKey: authKeys.me });
      void queryClient.invalidateQueries({ queryKey: notesKeys.all });
    },
    onError: (err) => setActionError(getErrorMessage(err)),
  });

  return (
    <section className="card form-card">
      <div className="section-heading compact">
        <span className="eyebrow">Admin &amp; Monetization</span>
        <h2>Users, roles &amp; subscription plans</h2>
        <p className="muted">
          Manage customer access here, or connect Stripe webhooks to toggle the <code>plan</code> field automatically.
        </p>
      </div>
      {actionError && <div className="alert alert-error form-alert-gap"><span>{actionError}</span></div>}

      {usersQuery.isLoading ? (
        <LoadingState label="Loading users..." />
      ) : usersQuery.isError ? (
        <ErrorBanner message={getErrorMessage(usersQuery.error)} />
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Role</th>
                <th>Plan</th>
                <th className="actions-col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {(usersQuery.data?.users ?? []).map((user) => (
                <tr key={user.id}>
                  <td>
                    <div className="strong">{user.name}</div>
                    <div className="muted small-text">{user.email}</div>
                  </td>
                  <td>
                    <span className="badge">{user.role}</span>
                  </td>
                  <td>
                    <span className={`badge ${user.plan === "pro" ? "badge-pro" : ""}`}>{user.plan}</span>
                  </td>
                  <td className="actions-col">
                    <div className="row-actions">
                      <button
                        type="button"
                        className="btn btn-sm btn-secondary"
                        disabled={updateMutation.isPending}
                        onClick={() =>
                          updateMutation.mutate({
                            userId: user.id,
                            input: { plan: user.plan === "pro" ? "free" : "pro" },
                          })
                        }
                      >
                        {user.plan === "pro" ? "Set free" : "Upgrade to Pro"}
                      </button>
                      {user.id !== currentUser.id && (
                        <button
                          type="button"
                          className="btn btn-sm btn-ghost"
                          disabled={updateMutation.isPending}
                          onClick={() =>
                            updateMutation.mutate({
                              userId: user.id,
                              input: { role: user.role === "admin" ? "user" : "admin" },
                            })
                          }
                        >
                          {user.role === "admin" ? "Revoke admin" : "Make admin"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export function AccountPage() {
  const { user, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [isResending, setIsResending] = useState(false);
  const [devToken, setDevToken] = useState<string | null>(null);

  if (isLoading) {
    return (
      <div className="card">
        <LoadingState label="Loading account..." />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-shell">
        <section className="card form-card page-stack">
          <h1>Sign in required</h1>
          <p className="muted">Create an account or sign in to manage your profile and sessions.</p>
          <div className="form-actions">
            <Link to="/login" search={{ redirect: "/account" }} className="btn btn-primary">
              Sign in
            </Link>
            <Link to="/register" className="btn btn-secondary">
              Create account
            </Link>
          </div>
        </section>
      </div>
    );
  }

  const handleResendVerification = async () => {
    setVerifyError(null);
    setIsResending(true);
    try {
      const res = await authApi.resendVerification();
      setVerifyMsg(res.message);
      setDevToken(res.devVerificationToken ?? null);
    } catch (err) {
      setVerifyError(getErrorMessage(err));
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="page-stack">
      <section className="card form-card">
        <div className="detail-header">
          <div className="avatar" aria-hidden="true">
            {getInitials(user.name)}
          </div>
          <div>
            <span className="eyebrow">Account &amp; security</span>
            <h1>{user.name}</h1>
            <p className="muted">
              {user.email} &middot; <span className="badge">{user.role}</span>{" "}
              <span className={`badge ${user.plan === "pro" ? "badge-pro" : ""}`}>{user.plan} plan</span>{" "}
              {user.emailVerified ? (
                <span className="badge badge-verified">Email verified</span>
              ) : (
                <span className="badge badge-warn">Email unverified</span>
              )}
            </p>
          </div>
        </div>

        {!user.emailVerified && (
          <div className="alert alert-warn form-alert-gap" role="status">
            <div>
              <span>{verifyMsg ?? "Verify your email address to secure your account."}</span>
              {verifyError && (
                <div className="alert alert-error" role="alert" style={{ marginTop: 8 }}>
                  {verifyError}
                </div>
              )}
              <div className="form-actions" style={{ marginTop: 8 }}>
                <button
                  type="button"
                  className="btn btn-sm btn-secondary"
                  disabled={isResending}
                  onClick={() => void handleResendVerification()}
                >
                  {isResending ? "Sending..." : "Send verification link"}
                </button>
                {devToken && (
                  <Link to="/verify-email" search={{ token: devToken }} className="btn btn-sm btn-primary">
                    Verify now (dev)
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      <ProfileSection key={user.id} user={user} />
      <ChangePasswordSection />
      <SessionsSection />
      {user.role === "admin" && <AdminSection currentUser={user} />}

      <div className="form-actions">
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            void logout().then(() => navigate({ to: "/" }));
          }}
        >
          Sign out of this device
        </button>
      </div>
    </div>
  );
}
