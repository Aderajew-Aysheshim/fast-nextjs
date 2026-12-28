import { randomUUID } from "node:crypto";
import type { Database } from "bun:sqlite";
import type {
  Note,
  NoteUsage,
  PublicUser,
} from "../../../../shared/types/index";
import { getAuthDb } from "../../auth/db";
import { HttpError } from "../../utils/http-error";
import { getBillingConfig } from "../billing/config";
import type { CreateNoteBody } from "./notes.schema";

interface NoteRow {
  id: string;
  user_id: string;
  title: string;
  content: string;
  created_at: string;
  updated_at: string;
}

let tableReady = false;

const getNotesDb = (): Database => {
  const db = getAuthDb();
  if (!tableReady) {
    db.run(`
      CREATE TABLE IF NOT EXISTS notes (
        id TEXT PRIMARY KEY,
        user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        content TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `);
    db.run("CREATE INDEX IF NOT EXISTS idx_notes_user_id ON notes(user_id, created_at DESC)");
    tableReady = true;
  }
  return db;
};

const toNote = (row: NoteRow): Note => ({
  id: row.id,
  title: row.title,
  content: row.content,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
});

const countNotes = (db: Database, userId: string): number => {
  const row = db
    .query("SELECT COUNT(*) as count FROM notes WHERE user_id = ?")
    .get(userId) as { count: number };
  return Number(row.count);
};

export const isProUser = (user: Pick<PublicUser, "plan" | "role">): boolean =>
  user.plan === "pro" || user.role === "admin";

export const getNoteUsage = (user: PublicUser): NoteUsage => {
  const db = getNotesDb();
  const used = countNotes(db, user.id);
  const pro = isProUser(user);
  const limit = pro ? null : getBillingConfig().freeNoteLimit;

  return {
    used,
    limit,
    plan: user.plan,
    canCreate: limit === null || used < limit,
    canExport: pro,
  };
};

export const listNotesForUser = (user: PublicUser): { notes: Note[]; usage: NoteUsage } => {
  const db = getNotesDb();
  const rows = db
    .query(
      "SELECT id, user_id, title, content, created_at, updated_at FROM notes WHERE user_id = ? ORDER BY created_at DESC, id DESC",
    )
    .all(user.id) as NoteRow[];

  return {
    notes: rows.map(toNote),
    usage: getNoteUsage(user),
  };
};

export const createNoteForUser = (user: PublicUser, input: CreateNoteBody): Note => {
  const db = getNotesDb();
  const limit = isProUser(user) ? null : getBillingConfig().freeNoteLimit;
  const now = new Date().toISOString();
  const id = randomUUID();

  db.exec("BEGIN IMMEDIATE");
  try {
    if (limit !== null) {
      const used = countNotes(db, user.id);
      if (used >= limit) {
        throw HttpError.forbidden(
          `Free plan includes ${limit} notes (you have ${used}). Upgrade to Pro for unlimited notes and CSV export.`,
        );
      }
    }

    db.query(
      "INSERT INTO notes (id, user_id, title, content, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)",
    ).run(id, user.id, input.title, input.content, now, now);

    db.exec("COMMIT");
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // Transaction already rolled back or not active.
    }
    throw error;
  }

  const row = db
    .query("SELECT id, user_id, title, content, created_at, updated_at FROM notes WHERE id = ?")
    .get(id) as NoteRow;
  return toNote(row);
};

export const deleteNoteForUser = (user: PublicUser, noteId: string): void => {
  const db = getNotesDb();
  const result = db
    .query("DELETE FROM notes WHERE id = ? AND user_id = ?")
    .run(noteId, user.id);
  if (result.changes === 0) {
    throw HttpError.notFound("Note not found");
  }
};

const escapeCsvCell = (value: string): string => {
  let safe = value;
  if (/^[=+\-@\t\r]/.test(safe)) {
    safe = `'${safe}`;
  }
  if (/[",\r\n]/.test(safe)) {
    safe = `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
};

export const buildNotesCsv = (user: PublicUser): string => {
  const db = getNotesDb();
  const rows = db
    .query(
      "SELECT id, user_id, title, content, created_at, updated_at FROM notes WHERE user_id = ? ORDER BY created_at DESC",
    )
    .all(user.id) as NoteRow[];

  const header = ["id", "title", "content", "created_at"].join(",");
  const lines = rows.map((row) =>
    [
      escapeCsvCell(row.id),
      escapeCsvCell(row.title),
      escapeCsvCell(row.content),
      escapeCsvCell(row.created_at),
    ].join(","),
  );

  return `﻿${[header, ...lines].join("\r\n")}\r\n`;
};
