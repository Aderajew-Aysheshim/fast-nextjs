export type UserRole = "user" | "admin";
export type PlanTier = "free" | "pro";

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  plan: PlanTier;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SessionInfo {
  id: string;
  createdAt: string;
  expiresAt: string;
  lastUsedAt: string;
  userAgent?: string;
  ip?: string;
  current: boolean;
}

export interface AuthResult {
  user: PublicUser;
  session: SessionInfo;
  token: string;
  devVerificationToken?: string;
}

export interface MeResponse {
  user: PublicUser;
  session: SessionInfo;
}

export interface MessageResponse {
  message: string;
}

export interface ForgotPasswordResponse {
  message: string;
  devResetToken?: string;
}

export interface UsersListResponse {
  users: PublicUser[];
  total: number;
}
