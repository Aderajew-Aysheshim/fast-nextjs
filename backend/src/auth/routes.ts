import { Router } from "express";
import type { Request, Response } from "express";
import type {
  ApiSuccess,
  AuthResult,
  ForgotPasswordResponse,
  MeResponse,
  MessageResponse,
  PublicUser,
  SessionInfo,
  UsersListResponse,
} from "../../../shared/types/index";
import { createRateLimiter } from "../middlewares/rate-limit";
import { validateBody } from "../middlewares/validate";
import { HttpError } from "../utils/http-error";
import { buildClearSessionCookie, buildSessionCookie } from "./cookies";
import { authConfig } from "./config";
import { requireAuth, requireRole } from "./middleware";
import {
  adminUpdateUser,
  changePassword,
  listUserSessions,
  listUsersForAdmin,
  loginUser,
  registerUser,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  revokeAllSessionsForUser,
  revokeSessionByToken,
  revokeSessionForUser,
  updateProfile,
  verifyEmailWithToken,
} from "./service";
import {
  adminUpdateUserSchema,
  changePasswordSchema,
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
} from "./schema";

const GENERIC_RESET_MESSAGE =
  "If an account exists for this email, a password reset link has been sent.";

const getMeta = (req: Request) => ({
  ip: req.ip,
  userAgent: typeof req.headers["user-agent"] === "string" ? req.headers["user-agent"] : undefined,
});

const setSessionCookie = (res: Response, token: string, expiresAt: string): void => {
  const maxAgeSeconds = Math.max(1, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  res.setHeader("Set-Cookie", buildSessionCookie(token, maxAgeSeconds));
};

export const authRouter = Router();

const authLimiter = createRateLimiter({
  windowMs: authConfig.rateLimits.auth.windowMs,
  limit: authConfig.rateLimits.auth.limit,
  keyPrefix: "auth",
});

authRouter.post(
  "/register",
  authLimiter,
  validateBody(registerSchema),
  async (req: Request, res: Response) => {
    const result = await registerUser(req.body, getMeta(req));
    setSessionCookie(res, result.token, result.session.expiresAt);
    const body: ApiSuccess<AuthResult> = { success: true, data: result };
    res.status(201).json(body);
  },
);

authRouter.post(
  "/login",
  authLimiter,
  createRateLimiter({
    windowMs: authConfig.rateLimits.login.windowMs,
    limit: authConfig.rateLimits.login.limit,
    keyPrefix: "login",
    skipSuccessfulRequests: true,
    message: "Too many failed login attempts. Please try again later.",
  }),
  validateBody(loginSchema),
  async (req: Request, res: Response) => {
    const result = await loginUser(req.body, getMeta(req));
    setSessionCookie(res, result.token, result.session.expiresAt);
    const body: ApiSuccess<AuthResult> = { success: true, data: result };
    res.status(200).json(body);
  },
);

authRouter.post("/logout", (req: Request, res: Response) => {
  revokeSessionByToken(req.authToken);
  res.setHeader("Set-Cookie", buildClearSessionCookie());
  const body: ApiSuccess<MessageResponse> = { success: true, data: { message: "Signed out." } };
  res.status(200).json(body);
});

authRouter.post("/logout-all", requireAuth, (req: Request, res: Response) => {
  revokeAllSessionsForUser(req.authUser!.id);
  res.setHeader("Set-Cookie", buildClearSessionCookie());
  const body: ApiSuccess<MessageResponse> = {
    success: true,
    data: { message: "Signed out of all devices." },
  };
  res.status(200).json(body);
});

authRouter.get("/me", requireAuth, (req: Request, res: Response) => {
  const body: ApiSuccess<MeResponse> = {
    success: true,
    data: {
      user: req.authUser!,
      session: { ...req.authSession!, current: true },
    },
  };
  res.status(200).json(body);
});

authRouter.patch(
  "/me",
  requireAuth,
  validateBody(updateProfileSchema),
  (req: Request, res: Response) => {
    const updatedUser = updateProfile(req.authUser!.id, req.body);
    req.authUser = updatedUser;
    const body: ApiSuccess<MeResponse> = {
      success: true,
      data: {
        user: updatedUser,
        session: { ...req.authSession!, current: true },
      },
    };
    res.status(200).json(body);
  },
);

authRouter.post(
  "/change-password",
  requireAuth,
  validateBody(changePasswordSchema),
  async (req: Request, res: Response) => {
    const { token, session } = await changePassword(
      req.authUser!.id,
      req.authSession!.id,
      req.body,
    );
    setSessionCookie(res, token, session.expiresAt);
    const body: ApiSuccess<{ message: string; token: string }> = {
      success: true,
      data: {
        message: "Password updated. All other devices have been signed out.",
        token,
      },
    };
    res.status(200).json(body);
  },
);

authRouter.get("/sessions", requireAuth, (req: Request, res: Response) => {
  const sessions = listUserSessions(req.authUser!.id, req.authSession!.id);
  const body: ApiSuccess<SessionInfo[]> = { success: true, data: sessions };
  res.status(200).json(body);
});

authRouter.delete("/sessions/:sessionId", requireAuth, (req: Request, res: Response) => {
  const sessionId = Array.isArray(req.params.sessionId)
    ? req.params.sessionId[0]
    : req.params.sessionId;
  if (!sessionId) throw HttpError.badRequest("Session ID is required");

  revokeSessionForUser(req.authUser!.id, sessionId);
  if (sessionId === req.authSession!.id) {
    res.setHeader("Set-Cookie", buildClearSessionCookie());
  }
  res.status(204).send();
});

authRouter.post(
  "/forgot-password",
  authLimiter,
  createRateLimiter({
    windowMs: authConfig.rateLimits.passwordReset.windowMs,
    limit: authConfig.rateLimits.passwordReset.limit,
    keyPrefix: "forgot-password",
  }),
  validateBody(forgotPasswordSchema),
  async (req: Request, res: Response) => {
    const devResetToken = await requestPasswordReset(req.body.email, getMeta(req));
    const body: ApiSuccess<ForgotPasswordResponse> = {
      success: true,
      data: {
        message: GENERIC_RESET_MESSAGE,
        ...(authConfig.exposeDevTokens && devResetToken ? { devResetToken } : {}),
      },
    };
    res.status(200).json(body);
  },
);

authRouter.post(
  "/reset-password",
  authLimiter,
  createRateLimiter({
    windowMs: authConfig.rateLimits.passwordReset.windowMs,
    limit: authConfig.rateLimits.passwordReset.limit,
    keyPrefix: "reset-password",
  }),
  validateBody(resetPasswordSchema),
  async (req: Request, res: Response) => {
    await resetPassword(req.body.token, req.body.password);
    res.setHeader("Set-Cookie", buildClearSessionCookie());
    const body: ApiSuccess<MessageResponse> = {
      success: true,
      data: { message: "Password updated. Please sign in with your new password." },
    };
    res.status(200).json(body);
  },
);

authRouter.post(
  "/verify-email",
  authLimiter,
  validateBody(verifyEmailSchema),
  (req: Request, res: Response) => {
  verifyEmailWithToken(req.body.token);
  const body: ApiSuccess<MessageResponse> = {
    success: true,
    data: { message: "Email verified successfully." },
  };
  res.status(200).json(body);
});

authRouter.post(
  "/resend-verification",
  requireAuth,
  async (req: Request, res: Response) => {
    const devVerificationToken = await resendVerification(req.authUser!, getMeta(req));
    const body: ApiSuccess<{ message: string; devVerificationToken?: string }> = {
      success: true,
      data: {
        message: req.authUser!.emailVerified
          ? "Your email is already verified."
          : "Verification email sent.",
        ...(authConfig.exposeDevTokens && devVerificationToken ? { devVerificationToken } : {}),
      },
    };
    res.status(200).json(body);
  },
);

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole("admin"));

adminRouter.get("/users", (_req: Request, res: Response) => {
  const users = listUsersForAdmin();
  const body: ApiSuccess<UsersListResponse> = {
    success: true,
    data: { users, total: users.length },
  };
  res.status(200).json(body);
});

adminRouter.patch(
  "/users/:userId",
  validateBody(adminUpdateUserSchema),
  (req: Request, res: Response) => {
    const userId = Array.isArray(req.params.userId) ? req.params.userId[0] : req.params.userId;
    if (!userId) throw HttpError.badRequest("User ID is required");

    const updated = adminUpdateUser(req.authUser!, userId, req.body, getMeta(req));
    const body: ApiSuccess<{ user: PublicUser }> = { success: true, data: { user: updated } };
    res.status(200).json(body);
  },
);
