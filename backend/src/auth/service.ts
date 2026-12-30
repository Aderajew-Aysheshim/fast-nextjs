import { randomUUID } from "node:crypto";
import type {
  AuthResult,
  PlanTier,
  PublicUser,
  SessionInfo,
  UserRole,
} from "../../../shared/types/index";
import { HttpError } from "../utils/http-error";
import { auditLog } from "./audit";
import { authConfig } from "./config";
import { generateToken, hashToken } from "./crypto";
import {
  cleanupExpiredRows,
  getAuthDb,
  getUserRowByEmail,
  getUserRowById,
  toPublicUser,
  toSessionInfo,
} from "./db";
import type { SessionRow, UserRow } from "./db";
import { sendPasswordResetEmail, sendVerificationEmail } from "./mailer";
import { hashPassword, verifyDummyPassword, verifyPassword } from "./password";

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export interface ResolvedSession {
  user: PublicUser;
  session: SessionInfo;
  token: string;
  refreshCookie: boolean;
}

const MAX_RESET_REQUESTS_PER_EMAIL = 3;
const EMAIL_COOLDOWN_WINDOW_MS = 15 * 60_000;
const emailCooldowns = new Map<string, number[]>();

const isEmailCoolingDown = (keyHash: string): boolean => {
  const now = Date.now();
  for (const [key, timestamps] of emailCooldowns) {
    if (timestamps.every((ts) => now - ts >= EMAIL_COOLDOWN_WINDOW_MS)) {
      emailCooldowns.delete(key);
    }
  }
  const timestamps = (emailCooldowns.get(keyHash) ?? []).filter(
    (ts) => now - ts < EMAIL_COOLDOWN_WINDOW_MS,
  );
  if (timestamps.length >= MAX_RESET_REQUESTS_PER_EMAIL) {
    emailCooldowns.set(keyHash, timestamps);
    return true;
  }
  timestamps.push(now);
  emailCooldowns.set(keyHash, timestamps);
  return false;
};

const getUserRowByTokenHash = (tokenHash: string, type: "verify_email" | "reset_password") => {
  const db = getAuthDb();
  const tokenRow = db
    .query("SELECT * FROM auth_tokens WHERE token_hash = ? AND type = ?")
    .get(tokenHash, type) as
    | { token_hash: string; user_id: string; expires_at: string; type: string }
    | null
    | undefined;

  if (!tokenRow) return null;
  if (new Date(tokenRow.expires_at).getTime() <= Date.now()) {
    db.query("DELETE FROM auth_tokens WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return tokenRow;
};

const issueTokenForUser = (
  userId: string,
  type: "verify_email" | "reset_password",
  ttlMs: number,
): string => {
  const db = getAuthDb();
  db.query("DELETE FROM auth_tokens WHERE user_id = ? AND type = ?").run(userId, type);
  const rawToken = generateToken(32);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMs).toISOString();
  db.query(
    "INSERT INTO auth_tokens (token_hash, user_id, type, expires_at, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(hashToken(rawToken), userId, type, expiresAt, now.toISOString());
  return rawToken;
};

const createSession = (
  userId: string,
  rememberMe: boolean,
  meta: RequestMeta,
): { row: SessionRow; rawToken: string } => {
  const db = getAuthDb();
  const now = new Date();
  const ttlMs = rememberMe ? authConfig.rememberMeTtlMs : authConfig.sessionTtlMs;
  const rawToken = generateToken(32);
  const row: SessionRow = {
    id: randomUUID(),
    token_hash: hashToken(rawToken),
    user_id: userId,
    created_at: now.toISOString(),
    expires_at: new Date(now.getTime() + ttlMs).toISOString(),
    last_used_at: now.toISOString(),
    ttl_ms: ttlMs,
    ip: meta.ip ?? null,
    user_agent: meta.userAgent ? meta.userAgent.slice(0, 255) : null,
  };

  db.query(
    "INSERT INTO sessions (id, token_hash, user_id, created_at, expires_at, last_used_at, ttl_ms, ip, user_agent) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
  ).run(
    row.id,
    row.token_hash,
    row.user_id,
    row.created_at,
    row.expires_at,
    row.last_used_at,
    row.ttl_ms,
    row.ip,
    row.user_agent,
  );

  return { row, rawToken };
};

export const resolveSessionToken = (
  rawToken: string,
  expectedUserId?: string,
): ResolvedSession | null => {
  if (!rawToken || rawToken.length > 512) return null;
  const db = getAuthDb();
  const row = db
    .query("SELECT * FROM sessions WHERE token_hash = ?")
    .get(hashToken(rawToken)) as SessionRow | null | undefined;

  if (!row || (expectedUserId && row.user_id !== expectedUserId)) {
    return null;
  }

  const expiresAtMs = new Date(row.expires_at).getTime();
  const now = Date.now();
  if (expiresAtMs <= now) {
    db.query("DELETE FROM sessions WHERE id = ?").run(row.id);
    return null;
  }

  const userRow = getUserRowById(row.user_id);
  if (!userRow) {
    db.query("DELETE FROM sessions WHERE id = ?").run(row.id);
    return null;
  }

  let refreshCookie = false;
  const lastUsedMs = new Date(row.last_used_at).getTime();
  if (now - lastUsedMs > 60_000) {
    row.last_used_at = new Date(now).toISOString();
    db.query("UPDATE sessions SET last_used_at = ? WHERE id = ?").run(row.last_used_at, row.id);
  }

  if (row.ttl_ms > 0 && expiresAtMs - now < row.ttl_ms / 2) {
    row.expires_at = new Date(now + row.ttl_ms).toISOString();
    db.query("UPDATE sessions SET expires_at = ? WHERE id = ?").run(row.expires_at, row.id);
    refreshCookie = true;
  }

  return {
    user: toPublicUser(userRow),
    session: toSessionInfo(row),
    token: rawToken,
    refreshCookie,
  };
};

export const registerUser = async (
  input: { name: string; email: string; password: string },
  meta: RequestMeta,
): Promise<AuthResult> => {
  cleanupExpiredRows();
  const email = input.email.trim().toLowerCase();
  if (getUserRowByEmail(email)) {
    auditLog("auth.register_blocked", { ip: meta.ip, email, reason: "email_exists" });
    throw HttpError.conflict("An account with this email already exists");
  }

  const passwordHash = await hashPassword(input.password);
  const now = new Date().toISOString();
  const role: UserRole = authConfig.adminEmails.includes(email) ? "admin" : "user";

  const db = getAuthDb();
  const existingCount = (
    db.query("SELECT COUNT(*) as count FROM users").get() as { count: number }
  ).count;
  const assignedRole: UserRole =
    role === "admin" || (authConfig.firstUserAdmin && existingCount === 0) ? "admin" : "user";
  const id = randomUUID();

  try {
    db.query(
      "INSERT INTO users (id, email, name, password_hash, role, plan, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 'free', 0, ?, ?)",
    ).run(id, email, input.name.trim(), passwordHash, assignedRole, now, now);
  } catch (error) {
    if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
      auditLog("auth.register_blocked", { ip: meta.ip, email, reason: "email_exists" });
      throw HttpError.conflict("An account with this email already exists");
    }
    throw error;
  }

  const userRow = getUserRowById(id);
  if (!userRow) throw new Error("Failed to create user");

  const session = createSession(id, false, meta);
  const verificationToken = issueTokenForUser(
    id,
    "verify_email",
    24 * 60 * 60 * 1000,
  );
  await sendVerificationEmail(email, verificationToken);
  auditLog("auth.register_success", { userId: id, ip: meta.ip });

  return {
    user: toPublicUser(userRow),
    session: toSessionInfo(session.row, session.row.id),
    token: session.rawToken,
    ...(authConfig.exposeDevTokens ? { devVerificationToken: verificationToken } : {}),
  };
};

export const loginUser = async (
  input: { email: string; password: string; rememberMe?: boolean },
  meta: RequestMeta,
): Promise<AuthResult> => {
  const email = input.email.trim().toLowerCase();
  const userRow = getUserRowByEmail(email);

  if (!userRow) {
    await verifyDummyPassword(input.password);
    auditLog("auth.login_failed", { ip: meta.ip, email, reason: "invalid_credentials" });
    throw HttpError.unauthorized("Invalid email or password");
  }

  const valid = await verifyPassword(input.password, userRow.password_hash);
  if (!valid) {
    auditLog("auth.login_failed", { userId: userRow.id, ip: meta.ip, reason: "invalid_credentials" });
    throw HttpError.unauthorized("Invalid email or password");
  }

  const session = createSession(userRow.id, Boolean(input.rememberMe), meta);
  auditLog("auth.login_success", { userId: userRow.id, ip: meta.ip });

  return {
    user: toPublicUser(userRow),
    session: toSessionInfo(session.row, session.row.id),
    token: session.rawToken,
  };
};

export const revokeSessionByToken = (rawToken: string | undefined): void => {
  if (!rawToken) return;
  getAuthDb().query("DELETE FROM sessions WHERE token_hash = ?").run(hashToken(rawToken));
};

export const revokeAllSessionsForUser = (userId: string): void => {
  getAuthDb().query("DELETE FROM sessions WHERE user_id = ?").run(userId);
};

export const listUserSessions = (userId: string, currentSessionId: string): SessionInfo[] => {
  cleanupExpiredRows();
  const rows = getAuthDb()
    .query("SELECT * FROM sessions WHERE user_id = ? ORDER BY last_used_at DESC LIMIT 50")
    .all(userId) as SessionRow[];
  return rows.map((row) => toSessionInfo(row, currentSessionId));
};

export const revokeSessionForUser = (userId: string, sessionId: string): void => {
  const result = getAuthDb()
    .query("DELETE FROM sessions WHERE id = ? AND user_id = ?")
    .run(sessionId, userId);
  if (result.changes === 0) {
    throw HttpError.notFound("Session not found");
  }
};

export const updateProfile = (userId: string, input: { name: string }): PublicUser => {
  const now = new Date().toISOString();
  getAuthDb()
    .query("UPDATE users SET name = ?, updated_at = ? WHERE id = ?")
    .run(input.name.trim(), now, userId);
  const row = getUserRowById(userId);
  if (!row) throw HttpError.notFound("User not found");
  return toPublicUser(row);
};

export const changePassword = async (
  userId: string,
  currentSessionId: string,
  input: { currentPassword: string; newPassword: string },
): Promise<{ token: string; session: SessionInfo }> => {
  const userRow = getUserRowById(userId);
  if (!userRow) throw HttpError.unauthorized("Account not found");

  const valid = await verifyPassword(input.currentPassword, userRow.password_hash);
  if (!valid) {
    auditLog("auth.change_password_failed", { userId, reason: "wrong_current_password" });
    throw HttpError.badRequest("Current password is incorrect", [
      { field: "currentPassword", message: "Current password is incorrect" },
    ]);
  }

  const newHash = await hashPassword(input.newPassword);
  const now = new Date();
  const ttlMs = authConfig.sessionTtlMs;
  const newExpires = new Date(now.getTime() + ttlMs).toISOString();
  const rawToken = generateToken(32);

  const db = getAuthDb();
  const tx = db.transaction(() => {
    db.query("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      newHash,
      now.toISOString(),
      userId,
    );
    db.query("DELETE FROM sessions WHERE user_id = ? AND id != ?").run(userId, currentSessionId);
    db.query("DELETE FROM auth_tokens WHERE user_id = ?").run(userId);
    db.query(
      "UPDATE sessions SET token_hash = ?, expires_at = ?, last_used_at = ?, ttl_ms = ? WHERE id = ? AND user_id = ?",
    ).run(hashToken(rawToken), newExpires, now.toISOString(), ttlMs, currentSessionId, userId);
  });
  tx();

  const session = resolveSessionToken(rawToken, userId);
  auditLog("auth.password_changed", { userId });
  return {
    token: rawToken,
    session: session
      ? session.session
      : {
          id: currentSessionId,
          createdAt: now.toISOString(),
          expiresAt: newExpires,
          lastUsedAt: now.toISOString(),
          current: true,
        },
  };
};

export const requestPasswordReset = async (
  emailInput: string,
  meta: RequestMeta,
): Promise<string | undefined> => {
  const email = emailInput.trim().toLowerCase();
  const userRow = getUserRowByEmail(email);
  if (!userRow) {
    auditLog("auth.password_reset_unknown_email", { ip: meta.ip });
    return undefined;
  }

  if (isEmailCoolingDown(hashToken(email))) {
    auditLog("auth.password_reset_cooldown", { userId: userRow.id, ip: meta.ip });
    return undefined;
  }

  const token = issueTokenForUser(userRow.id, "reset_password", 30 * 60 * 1000);
  await sendPasswordResetEmail(email, token);
  auditLog("auth.password_reset_requested", { userId: userRow.id, ip: meta.ip });
  return token;
};

export const resetPassword = async (token: string, newPassword: string): Promise<void> => {
  const tokenHash = hashToken(token);
  const tokenRow = getUserRowByTokenHash(tokenHash, "reset_password");
  if (!tokenRow) {
    auditLog("auth.password_reset_invalid_token");
    throw HttpError.badRequest("Password reset link is invalid or has expired. Request a new one.");
  }

  const passwordHash = await hashPassword(newPassword);
  const now = new Date().toISOString();
  const db = getAuthDb();

  const tx = db.transaction(() => {
    const consumed = db
      .query(
        "DELETE FROM auth_tokens WHERE token_hash = ? AND type = 'reset_password' AND expires_at > ?",
      )
      .run(tokenHash, now);
    if (consumed.changes !== 1) {
      throw HttpError.badRequest("Password reset link is invalid or has expired. Request a new one.");
    }
    db.query("DELETE FROM auth_tokens WHERE user_id = ?").run(tokenRow.user_id);
    db.query("UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?").run(
      passwordHash,
      now,
      tokenRow.user_id,
    );
    db.query("DELETE FROM sessions WHERE user_id = ?").run(tokenRow.user_id);
  });
  tx();
  auditLog("auth.password_reset_completed", { userId: tokenRow.user_id });
};

export const verifyEmailWithToken = (token: string): PublicUser => {
  const tokenHash = hashToken(token);
  const tokenRow = getUserRowByTokenHash(tokenHash, "verify_email");
  if (!tokenRow) {
    throw HttpError.badRequest("Verification link is invalid or has expired.");
  }

  const now = new Date().toISOString();
  const db = getAuthDb();

  const tx = db.transaction(() => {
    const consumed = db
      .query(
        "DELETE FROM auth_tokens WHERE token_hash = ? AND type = 'verify_email' AND expires_at > ?",
      )
      .run(tokenHash, now);
    if (consumed.changes !== 1) {
      throw HttpError.badRequest("Verification link is invalid or has expired.");
    }
    db.query("UPDATE users SET email_verified = 1, updated_at = ? WHERE id = ?").run(
      now,
      tokenRow.user_id,
    );
    db.query("DELETE FROM auth_tokens WHERE user_id = ? AND type = 'verify_email'").run(
      tokenRow.user_id,
    );
  });
  tx();
  auditLog("auth.email_verified", { userId: tokenRow.user_id });

  const row = getUserRowById(tokenRow.user_id);
  if (!row) throw HttpError.notFound("User not found");
  return toPublicUser(row);
};

export const resendVerification = async (
  user: PublicUser,
  meta: RequestMeta,
): Promise<string | undefined> => {
  if (user.emailVerified) return undefined;
  if (isEmailCoolingDown(hashToken(`verify:${user.email}`))) return undefined;
  const token = issueTokenForUser(user.id, "verify_email", 24 * 60 * 60 * 1000);
  await sendVerificationEmail(user.email, token);
  auditLog("auth.verification_resent", { userId: user.id, ip: meta.ip });
  return token;
};

export const seedDemoAdminIfEnabled = async (): Promise<void> => {
  if (!authConfig.seedDemoAdmin) return;
  const existing = getUserRowByEmail(authConfig.demoAdminEmail);
  if (existing) return;

  const now = new Date().toISOString();
  const passwordHash = await hashPassword(authConfig.demoAdminPassword);
  getAuthDb()
    .query(
      "INSERT INTO users (id, email, name, password_hash, role, plan, email_verified, created_at, updated_at) VALUES (?, ?, ?, ?, 'admin', 'pro', 1, ?, ?)",
    )
    .run(randomUUID(), authConfig.demoAdminEmail, "Demo Admin", passwordHash, now, now);
  auditLog("auth.demo_admin_seeded", { email: authConfig.demoAdminEmail });
};

export const listUsersForAdmin = (): PublicUser[] => {
  const rows = getAuthDb()
    .query("SELECT * FROM users ORDER BY created_at DESC LIMIT 200")
    .all() as UserRow[];
  return rows.map(toPublicUser);
};

export const adminUpdateUser = (
  actor: PublicUser,
  targetUserId: string,
  input: { role?: UserRole; plan?: PlanTier },
  meta: RequestMeta,
): PublicUser => {
  const target = getUserRowById(targetUserId);
  if (!target) throw HttpError.notFound("User not found");

  if (actor.id === targetUserId && input.role === "user") {
    throw HttpError.badRequest("You cannot remove your own admin role");
  }

  const nextRole = input.role ?? target.role;
  const nextPlan = input.plan ?? target.plan;
  getAuthDb()
    .query("UPDATE users SET role = ?, plan = ?, updated_at = ? WHERE id = ?")
    .run(nextRole, nextPlan, new Date().toISOString(), targetUserId);

  if (input.role && input.role !== target.role) {
    revokeAllSessionsForUser(targetUserId);
  }

  auditLog("admin.user_updated", {
    userId: actor.id,
    ip: meta.ip,
    targetUserId,
    role: nextRole,
    plan: nextPlan,
  });

  const updated = getUserRowById(targetUserId);
  if (!updated) throw HttpError.notFound("User not found");
  return toPublicUser(updated);
};
