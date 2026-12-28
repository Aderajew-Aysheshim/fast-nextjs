import { z } from "zod";

export const createNoteSchema = z.object({
  title: z
    .string({ error: "Title is required" })
    .trim()
    .min(1, "Title cannot be empty")
    .max(120, "Title must be at most 120 characters"),
  content: z
    .string()
    .max(10_000, "Content must be at most 10,000 characters")
    .optional()
    .default(""),
});

export type CreateNoteBody = z.infer<typeof createNoteSchema>;
