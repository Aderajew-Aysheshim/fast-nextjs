import { Database } from "bun:sqlite";
import fs from "node:fs";
import path from "node:path";
import type { PlanTier, PublicUser, SessionInfo, UserRole } from "../../../shared/types/index";
import { authConfig } from "./config";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  role: string;
  plan: string;
  email_verified: number;
  stripe_customer_id: string | null;
  stripe_subscription_id?: string | null;
  stripe_event_ts?: number;
  created_at: string;
  updated_at: string;
}

export interface SessionRow {
  id: string;
  token_hash: string;
  user_id: string;
  created_at: string;
  expires_at: string;
  last_used_at: string;
  ttl_ms: number;
  ip: string | null;
  user_agent: string | null;
}

export interface AuthTokenRow {
  token_hash: string;
  user_id: string;
  type: "verify_email" | "reset_password";
  expires_at: string;
  created_at: string;
}

let dbInstance: Database | null = null;

const ensureColumn = (db: Database, table: string, column: string, definition: string): void => {
  const columns = db.query(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!columns.some((col) => col.name === column)) {
    db.run(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
};

export const migrateDbSchema = (db: Database): void => {
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'user',
      plan TEXT NOT NULL DEFAULT 'free',
      email_verified INTEGER NOT NULL DEFAULT 0,
      stripe_customer_id TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      token_hash TEXT NOT NULL UNIQUE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      last_used_at TEXT NOT NULL,
      ttl_ms INTEGER NOT NULL DEFAULT 604800000,
      ip TEXT,
      user_agent TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions(user_id);
    CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);

    CREATE TABLE IF NOT EXISTS auth_tokens (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      type TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_auth_tokens_user_type ON auth_tokens(user_id, type);

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS stripe_events (
      id TEXT PRIMARY KEY,
      type TEXT NOT NULL,
      processed_at TEXT NOT NULL
    );
  `);

  ensureColumn(db, "users", "stripe_customer_id", "TEXT");
  ensureColumn(db, "users", "stripe_subscription_id", "TEXT");
  ensureColumn(db, "users", "stripe_event_ts", "INTEGER NOT NULL DEFAULT 0");
  db.run(
    "CREATE UNIQUE INDEX IF NOT EXISTS idx_users_stripe_customer ON users(stripe_customer_id) WHERE stripe_customer_id IS NOT NULL",
  );
};

export const getAuthDb = (): Database => {
  if (dbInstance) return dbInstance;

  const dbPath = authConfig.databasePath;
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const db = new Database(dbPath, { create: true });
  db.run("PRAGMA foreign_keys = ON");
  db.run("PRAGMA busy_timeout = 5000");
  if (dbPath !== ":memory:") {
    db.run("PRAGMA journal_mode = WAL");
  }

  migrateDbSchema(db);
  cleanupExpiredRows(db);

  const timer = setInterval(() => {
    try {
      cleanupExpiredRows(db);
    } catch {
      // Never crash the server during background maintenance.
    }
  }, authConfig.sessionCleanupIntervalMs);
  timer.unref();

  dbInstance = db;
  return db;
};

export const cleanupExpiredRows = (db: Database = getAuthDb()): void => {
  const now = new Date().toISOString();
  db.query("DELETE FROM sessions WHERE expires_at <= ?").run(now);
  db.query("DELETE FROM auth_tokens WHERE expires_at <= ?").run(now);
};

export const toPublicUser = (row: UserRow): PublicUser => ({
  id: row.id,
  name: row.name,
  email: row.email,
  role: (row.role === "admin" ? "admin" : "user") as UserRole,
  plan: (row.plan === "pro" ? "pro" : "free") as PlanTier,
  emailVerified: row.email_verified === 1,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

export const toSessionInfo = (row: SessionRow, currentSessionId?: string): SessionInfo => ({
  id: row.id,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
  lastUsedAt: row.last_used_at,
  ...(row.user_agent ? { userAgent: row.user_agent } : {}),
  ...(row.ip ? { ip: row.ip } : {}),
  current: currentSessionId ? row.id === currentSessionId : false,
});

export const getUserRowById = (userId: string): UserRow | undefined =>
  getAuthDb().query("SELECT * FROM users WHERE id = ?").get(userId) as UserRow | null | undefined ?? undefined;

export const getUserRowByEmail = (email: string): UserRow | undefined =>
  getAuthDb()
    .query("SELECT * FROM users WHERE email = ? COLLATE NOCASE")
    .get(email) as UserRow | null | undefined ?? undefined;
