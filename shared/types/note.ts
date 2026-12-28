import type { PlanTier } from "./auth";

export interface Note {
  id: string;
  title: string;
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface CreateNoteInput {
  title: string;
  content?: string;
}

export interface NoteUsage {
  used: number;
  limit: number | null;
  plan: PlanTier;
  canCreate: boolean;
  canExport: boolean;
}

export interface NotesListResponse {
  notes: Note[];
  usage: NoteUsage;
}
