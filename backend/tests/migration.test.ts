import { afterEach, describe, expect, it } from "bun:test";
import { Database } from "bun:sqlite";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { migrateDbSchema } from "../src/auth/db";

const tempFiles: string[] = [];

afterEach(() => {
  for (const file of tempFiles.splice(0)) {
    fs.rmSync(file, { force: true });
  }
});

describe("database schema migrations", () => {
  it("adds stripe_customer_id to pre-existing databases idempotently without losing data", () => {
    const file = path.join(
      os.tmpdir(),
      `fn-migration-test-${Date.now()}-${Math.random().toString(36).slice(2)}.sqlite`,
    );
    tempFiles.push(file, `${file}-wal`, `${file}-shm`);

    const db = new Database(file, { create: true });
    db.run(`
      CREATE TABLE users (
        id TEXT PRIMARY KEY,
        email TEXT NOT NULL UNIQUE COLLATE NOCASE,
        name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'user',
        plan TEXT NOT NULL DEFAULT 'free',
        email_verified INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    db.query(
      "INSERT INTO users (id, email, name, password_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run("u-legacy", "legacy@example.com", "Legacy User", "hash", new Date().toISOString(), new Date().toISOString());

    migrateDbSchema(db);
    migrateDbSchema(db);

    const columns = (db.query("PRAGMA table_info(users)").all() as { name: string }[]).map(
      (c) => c.name,
    );
    expect(columns).toContain("stripe_customer_id");

    db.query("UPDATE users SET stripe_customer_id = ? WHERE id = ?").run("cus_legacy_1", "u-legacy");
    const row = db
      .query("SELECT email, stripe_customer_id FROM users WHERE id = ?")
      .get("u-legacy") as { email: string; stripe_customer_id: string };
    expect(row.email).toBe("legacy@example.com");
    expect(row.stripe_customer_id).toBe("cus_legacy_1");

    db.close();
  });
});
