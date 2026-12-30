import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { Link, useSearch } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import type { BillingConfigResponse } from "../../../../shared/types/index";
import { useAuth } from "../../features/auth/useAuth";
import { authKeys } from "../../features/auth/api";
import { billingApi, notesApi, notesKeys } from "../../features/notes/api";
import {
  useBillingConfig,
  useCreateNote,
  useDeleteNote,
  useNotes,
} from "../../features/notes/hooks";
import { getErrorMessage } from "../../lib/errors";

interface LocalUpgradeCardProps {
  email: string;
  commandText: string;
}

function LocalUpgradeCard({ email, commandText }: LocalUpgradeCardProps) {
  const [copied, setCopied] = useState(false);

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(commandText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="upgrade-card">
      <h3>Test the real Stripe upgrade flow locally</h3>
      <p className="muted small-text">
        Stripe API keys are not set on this machine, so checkout runs in sandbox simulation mode. This
        sends a cryptographically signed <code>checkout.session.completed</code> webhook to your
        backend and upgrades <strong>{email}</strong> through the exact production code path.
      </p>
      <div className="command-box">
        <code>{commandText}</code>
        <button type="button" className="btn btn-sm btn-secondary" onClick={() => void copyCommand()}>
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <p className="muted small-text">
        Run the command in your terminal, then click <strong>Refresh plan</strong> below. Your plan
        becomes <code>pro</code> in SQLite, unlocking unlimited notes and CSV export.
      </p>
    </div>
  );
}

export function NotesPage() {
  const { user, isLoading: authLoading } = useAuth();
  const search = useSearch({ from: "/notes" });
  const queryClient = useQueryClient();

  const notesQuery = useNotes(Boolean(user));
  const billingConfig = useBillingConfig();
  const createMutation = useCreateNote();
  const deleteMutation = useDeleteNote();

  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [showLocalUpgrade, setShowLocalUpgrade] = useState(false);
  const [upgradeMessage, setUpgradeMessage] = useState<string | null>(null);
  const [isUpgrading, setIsUpgrading] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isPortalLoading, setIsPortalLoading] = useState(false);

  useEffect(() => {
    if (search.upgraded === "1") {
      void queryClient.invalidateQueries({ queryKey: authKeys.me });
      void queryClient.invalidateQueries({ queryKey: notesKeys.all });
    }
  }, [search.upgraded, queryClient]);

  const refreshPlanAndNotes = async () => {
    await queryClient.invalidateQueries({ queryKey: authKeys.me });
    await queryClient.invalidateQueries({ queryKey: notesKeys.all });
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError(null);
    if (!title.trim()) return;
    try {
      await createMutation.mutateAsync({ title: title.trim(), content: content.trim() });
      setTitle("");
      setContent("");
    } catch (error) {
      setActionError(getErrorMessage(error));
    }
  };

  const handleUpgrade = async () => {
    setActionError(null);
    setIsUpgrading(true);
    try {
      const result = await billingApi.createCheckout();
      if (result.configured && result.url) {
        window.location.href = result.url;
        return;
      }
      setUpgradeMessage(result.message ?? "Local test mode active.");
      setShowLocalUpgrade(true);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsUpgrading(false);
    }
  };

  const handleManageBilling = async () => {
    setActionError(null);
    setIsPortalLoading(true);
    try {
      const result = await billingApi.createPortal();
      window.location.href = result.url;
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsPortalLoading(false);
    }
  };

  const handleExport = async () => {
    setActionError(null);
    setIsExporting(true);
    try {
      const { blob, filename } = await notesApi.exportCsv();
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (error) {
      setActionError(getErrorMessage(error));
    } finally {
      setIsExporting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="page-stack">
        <p className="muted">Checking your session...</p>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="auth-shell">
        <section className="card form-card">
          <span className="eyebrow">Monetization Demo</span>
          <h1>Pro Notes workspace</h1>
          <p className="muted">
            Free accounts get 3 notes. Pro accounts get unlimited notes and CSV export. Sign in to try
            the complete subscription loop with real signed webhooks.
          </p>
          <div className="form-actions">
            <Link to="/login" search={{ redirect: "/notes" }} className="btn btn-primary">
              Sign in
            </Link>
            <Link to="/register" search={{ redirect: "/notes" }} className="btn btn-secondary">
              Create free account
            </Link>
          </div>
          {import.meta.env.DEV && (
            <p className="muted small-text" style={{ marginTop: 12 }}>
              Tip: demo admin <code>admin@fastnextjs.dev</code> / <code>Admin12345!</code> (local only)
            </p>
          )}
        </section>
      </div>
    );
  }

  const usage = notesQuery.data?.usage;
  const notes = notesQuery.data?.notes ?? [];
  const config: BillingConfigResponse | undefined = billingConfig.data;
  const priceLabel = config?.proPriceLabel ?? "$19/month";
  const isPro = usage ? usage.canExport : user.plan === "pro" || user.role === "admin";
  const limit = usage?.limit ?? null;
  const used = usage?.used ?? 0;
  const usedPct = limit && limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const upgradeCommand = 'node scripts/simulate-stripe-event.mjs --email "<your-email>"';

  return (
    <div className="page-stack">
      <section className="hero-card">
        <div className="hero-copy">
          <span className="eyebrow">Built with requirePlan(&quot;pro&quot;) and Stripe webhooks</span>
          <h1>Pro Notes — monetization in action.</h1>
          <p>
            This is a complete paid SaaS feature you can clone and adapt: free tier quotas enforced in
            SQLite transactions, Pro-only exports, and automatic plan upgrades from Stripe webhooks.
          </p>
        </div>
      </section>

      {search.upgraded === "1" && (
        <div className="alert alert-success">
          Payment completed! Stripe redirected you back. Your webhook has been processed — click{" "}
          <strong>Refresh plan</strong> below if your badge hasn&apos;t updated yet.
        </div>
      )}
      {search.checkout === "canceled" && (
        <div className="alert">Checkout was canceled — you can upgrade anytime below.</div>
      )}
      {actionError && (
        <div className="alert alert-error" role="alert">
          {actionError}
        </div>
      )}
      {notesQuery.isError && (
        <div className="alert alert-error" role="alert">
          <span>Could not load your notes: {getErrorMessage(notesQuery.error)}</span>{" "}
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => void notesQuery.refetch()}
          >
            Retry
          </button>
        </div>
      )}
      {upgradeMessage && !showLocalUpgrade && (
        <div className="alert" role="status">
          {upgradeMessage}
        </div>
      )}

      <section className="card form-card">
        <div className="list-header">
          <div className="form-actions" style={{ alignItems: "center", gap: 8 }}>
            <h2 style={{ margin: 0 }}>Current plan:</h2>
            <span className={`badge ${isPro ? "badge-pro" : ""}`}>
              {isPro ? "PRO" : "FREE"}
              {user.role === "admin" ? " · admin" : ""}
            </span>
          </div>
          <div className="form-actions">
            <button
              type="button"
              className="btn btn-sm btn-ghost"
              onClick={() => void refreshPlanAndNotes()}
            >
              Refresh plan
            </button>
            {isPro ? (
              <>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => void handleExport()}
                  disabled={isExporting}
                >
                  {isExporting ? "Exporting..." : "Export CSV (Pro)"}
                </button>
                {config?.configured && (
                  <button
                    type="button"
                    className="btn btn-sm btn-secondary"
                    onClick={() => void handleManageBilling()}
                    disabled={isPortalLoading}
                  >
                    {isPortalLoading ? "Opening..." : "Manage billing"}
                  </button>
                )}
              </>
            ) : (
              <button
                type="button"
                className="btn btn-sm btn-primary"
                onClick={() => void handleUpgrade()}
                disabled={isUpgrading}
              >
                {isUpgrading ? "Starting checkout..." : `Upgrade to Pro — ${priceLabel}`}
              </button>
            )}
          </div>
        </div>

        <div className="usage-meter-block">
          <div className="list-header small-text muted">
            <span>
              {limit === null
                ? `${used} notes · unlimited on Pro`
                : `${used} of ${limit} free notes used`}
            </span>
            <span>{limit === null ? "Unlimited" : `${usedPct}%`}</span>
          </div>
          <div
            className="usage-track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={limit ?? used}
            aria-valuenow={used}
            aria-valuetext={limit === null ? `${used} notes, unlimited on Pro` : `${used} of ${limit} free notes`}
          >
            <div className="usage-fill" style={{ width: `${usedPct}%` }} />
          </div>
          <p className="muted small-text">
            Free perks: {limit ?? 3} notes, cloud persistence per account. Pro perks ({priceLabel}):
            unlimited notes, CSV export, priority roadmap. Code: <code>requirePlan(&quot;pro&quot;)</code> in{" "}
            <code>backend/src/modules/notes/notes.routes.ts</code>.
          </p>
        </div>

        {showLocalUpgrade && !isPro && (
          <LocalUpgradeCard email={user.email} commandText={upgradeCommand} />
        )}
      </section>

      <section className="card form-card">
        <div className="section-heading compact">
          <h2>Create a note</h2>
          <p className="muted">
            {usage && !usage.canCreate
              ? `You've hit the ${limit}-note free limit. Upgrade to Pro or delete a note to make room.`
              : "Saved to SQLite and scoped to your user ID only."}
          </p>
        </div>
        <form className="student-form" onSubmit={(e) => void handleCreate(e)}>
          <div className="field">
            <label htmlFor="note-title">Title</label>
            <input
              id="note-title"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Ship onboarding emails"
              maxLength={120}
              required
              disabled={createMutation.isPending || !usage || !usage.canCreate}
            />
          </div>
          <div className="field">
            <label htmlFor="note-content">Content</label>
            <textarea
              id="note-content"
              rows={3}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Write your note here..."
              maxLength={10_000}
              disabled={createMutation.isPending || !usage || !usage.canCreate}
            />
          </div>
          <div className="form-actions">
            <button
              type="submit"
              className="btn btn-primary"
              disabled={createMutation.isPending || !title.trim() || !usage || !usage.canCreate}
            >
              {createMutation.isPending ? "Saving..." : "Add note"}
            </button>
            {usage && !usage.canCreate && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void handleUpgrade()}
              >
                Unlock unlimited notes
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="section-block">
        <div className="section-heading">
          <h2>Your notes ({notes.length})</h2>
          <p className="muted">Protected by requireAuth — only you can read or delete these notes.</p>
        </div>
        {notesQuery.isLoading ? (
          <p className="muted">Loading notes...</p>
        ) : notes.length === 0 ? (
          <div className="card feature-card">
            <p className="muted">No notes yet. Create your first note above.</p>
          </div>
        ) : (
          <div className="notes-grid">
            {notes.map((note) => (
              <article key={note.id} className="card note-card">
                <div className="list-header">
                  <h3>{note.title}</h3>
                  <button
                    type="button"
                    className="btn btn-sm btn-danger"
                    aria-label={`Delete note ${note.title}`}
                    onClick={() => {
                      setActionError(null);
                      deleteMutation.mutate(note.id, {
                        onError: (err) => setActionError(getErrorMessage(err)),
                      });
                    }}
                    disabled={deleteMutation.isPending}
                  >
                    Delete
                  </button>
                </div>
                {note.content && <p className="note-content">{note.content}</p>}
                <small className="muted">{new Date(note.createdAt).toLocaleString()}</small>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
