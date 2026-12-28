import type {
  AuthResult,
  ForgotPasswordResponse,
  MeResponse,
  MessageResponse,
  PlanTier,
  PublicUser,
  SessionInfo,
  UserRole,
  UsersListResponse,
} from "../../../../shared/types/index";
import { ApiError, apiRequest } from "../../lib/api";

export interface LoginInput {
  email: string;
  password: string;
  rememberMe?: boolean;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export const authKeys = {
  me: ["auth", "me"] as const,
  sessions: ["auth", "sessions"] as const,
};

export const adminKeys = {
  users: ["admin", "users"] as const,
};

export const authApi = {
  getSession: async (): Promise<MeResponse | null> => {
    try {
      return await apiRequest<MeResponse>("/api/auth/me");
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) return null;
      throw error;
    }
  },
  login: (input: LoginInput) =>
    apiRequest<AuthResult>("/api/auth/login", { method: "POST", body: input }),
  register: (input: RegisterInput) =>
    apiRequest<AuthResult>("/api/auth/register", { method: "POST", body: input }),
  logout: () =>
    apiRequest<MessageResponse>("/api/auth/logout", { method: "POST" }),
  logoutAll: () =>
    apiRequest<MessageResponse>("/api/auth/logout-all", { method: "POST" }),
  updateProfile: (input: { name: string }) =>
    apiRequest<MeResponse>("/api/auth/me", { method: "PATCH", body: input }),
  changePassword: (input: { currentPassword: string; newPassword: string }) =>
    apiRequest<{ message: string; token: string }>("/api/auth/change-password", {
      method: "POST",
      body: input,
    }),
  listSessions: () => apiRequest<SessionInfo[]>("/api/auth/sessions"),
  revokeSession: (sessionId: string) =>
    apiRequest<void>(`/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
      method: "DELETE",
    }),
  forgotPassword: (email: string) =>
    apiRequest<ForgotPasswordResponse>("/api/auth/forgot-password", {
      method: "POST",
      body: { email },
    }),
  resetPassword: (input: { token: string; password: string }) =>
    apiRequest<MessageResponse>("/api/auth/reset-password", {
      method: "POST",
      body: input,
    }),
  verifyEmail: (token: string) =>
    apiRequest<MessageResponse>("/api/auth/verify-email", {
      method: "POST",
      body: { token },
    }),
  resendVerification: () =>
    apiRequest<{ message: string; devVerificationToken?: string }>(
      "/api/auth/resend-verification",
      { method: "POST" },
    ),
};

export const adminApi = {
  listUsers: () => apiRequest<UsersListResponse>("/api/admin/users"),
  updateUser: (userId: string, input: { role?: UserRole; plan?: PlanTier }) =>
    apiRequest<{ user: PublicUser }>(
      `/api/admin/users/${encodeURIComponent(userId)}`,
      { method: "PATCH", body: input },
    ),
};
