import { z } from "zod";

export const createStudentSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
  email: z
    .email("A valid email address is required")
    .transform((value) => value.toLowerCase()),
  age: z
    .number()
    .int("Age must be an integer")
    .min(1, "Age must be positive")
    .max(120, "Age must be at most 120"),
  major: z.string().trim().min(2, "Major must be at least 2 characters").max(100),
});

export const updateStudentSchema = createStudentSchema
  .partial()
  .refine((value) => Object.keys(value).length > 0, {
    message: "Provide at least one field to update",
  });
