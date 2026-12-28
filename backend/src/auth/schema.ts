import { z } from "zod";
import { authConfig } from "./config";

const COMMON_WEAK_PASSWORDS = new Set([
  "password",
  "password1",
  "password123",
  "1234567890",
  "12345678901",
  "qwerty12345",
  "qwertyuiop",
  "iloveyou123",
  "admin12345",
  "letmein1234",
  "welcome1234",
  "changeme123",
]);

export const emailField = z.preprocess(
  (value) => (typeof value === "string" ? value.trim().toLowerCase() : value),
  z.email("Enter a valid email address").max(254, "Email must be at most 254 characters"),
);

export const passwordField = z
  .string()
  .min(
    authConfig.passwordMinLength,
    `Password must be at least ${authConfig.passwordMinLength} characters`,
  )
  .max(
    authConfig.passwordMaxLength,
    `Password must be at most ${authConfig.passwordMaxLength} characters`,
  )
  .regex(/[A-Za-z]/, "Password must include at least one letter")
  .regex(/[0-9]/, "Password must include at least one number")
  .refine(
    (value) => !COMMON_WEAK_PASSWORDS.has(value.toLowerCase()),
    "Password is too common. Choose a stronger passphrase",
  );

export const nameField = z.string().trim().min(2, "Name must be at least 2 characters").max(80);

export const registerSchema = z.object({
  name: nameField,
  email: emailField,
  password: passwordField,
});

export const loginSchema = z.object({
  email: emailField,
  password: z.string().min(1, "Password is required").max(256),
  rememberMe: z.boolean().optional(),
});

export const updateProfileSchema = z.object({
  name: nameField,
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required").max(256),
  newPassword: passwordField,
});

export const forgotPasswordSchema = z.object({
  email: emailField,
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, "Reset token is invalid").max(512),
  password: passwordField,
});

export const verifyEmailSchema = z.object({
  token: z.string().min(16, "Verification token is invalid").max(512),
});

export const adminUpdateUserSchema = z
  .object({
    role: z.enum(["user", "admin"]).optional(),
    plan: z.enum(["free", "pro"]).optional(),
  })
  .refine((value) => value.role !== undefined || value.plan !== undefined, {
    message: "Provide role or plan to update",
  });

export type RegisterSchemaInput = z.infer<typeof registerSchema>;
export type LoginSchemaInput = z.infer<typeof loginSchema>;
export type ChangePasswordSchemaInput = z.infer<typeof changePasswordSchema>;
export type UpdateProfileSchemaInput = z.infer<typeof updateProfileSchema>;
export type AdminUpdateUserSchemaInput = z.infer<typeof adminUpdateUserSchema>;
