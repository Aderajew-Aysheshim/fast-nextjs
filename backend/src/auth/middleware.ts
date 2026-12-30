import type { RequestHandler } from "express";
import type { PlanTier, PublicUser, SessionInfo, UserRole } from "../../../shared/types/index";
import { HttpError } from "../utils/http-error";
import { buildSessionCookie, parseCookies } from "./cookies";
import { authConfig } from "./config";
import { resolveSessionToken } from "./service";

declare global {
  namespace Express {
    interface Request {
      authUser?: PublicUser;
      authSession?: SessionInfo;
      authToken?: string;
      authTokenSource?: "cookie" | "bearer";
    }
  }
}

export const extractRequestToken = (
  headers: { authorization?: string | undefined; cookie?: string | undefined },
): { token: string; source: "cookie" | "bearer" } | null => {
  const authHeader = headers.authorization;
  if (authHeader && /^Bearer\s+/i.test(authHeader)) {
    const bearerToken = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (bearerToken) return { token: bearerToken, source: "bearer" };
  }

  const cookieToken = parseCookies(headers.cookie)[authConfig.cookieName];
  if (cookieToken) return { token: cookieToken, source: "cookie" };

  return null;
};

export const attachAuth: RequestHandler = async (req, res, next) => {
  try {
    const extracted = extractRequestToken(req.headers);
    if (!extracted) {
      next();
      return;
    }

    req.authToken = extracted.token;
    req.authTokenSource = extracted.source;
    const resolved = resolveSessionToken(extracted.token);
    if (resolved) {
      req.authUser = resolved.user;
      req.authSession = { ...resolved.session, current: true };
      if (extracted.source === "cookie" && resolved.refreshCookie) {
        const maxAgeSeconds = Math.max(
          1,
          Math.floor((Date.parse(resolved.session.expiresAt) - Date.now()) / 1000),
        );
        res.append("Set-Cookie", buildSessionCookie(extracted.token, maxAgeSeconds));
      }
    }
    next();
  } catch (error) {
    next(error);
  }
};

export const requireAuth: RequestHandler = (req, _res, next) => {
  if (!req.authUser || !req.authSession) {
    next(HttpError.unauthorized("Sign in to access this resource or provide a Bearer token."));
    return;
  }
  next();
};

export const requireRole =
  (...roles: UserRole[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.authUser) {
      next(HttpError.unauthorized("Sign in to access this resource."));
      return;
    }
    if (!roles.includes(req.authUser.role)) {
      next(HttpError.forbidden("Insufficient permissions for this action."));
      return;
    }
    next();
  };

export const requirePlan =
  (...plans: PlanTier[]): RequestHandler =>
  (req, _res, next) => {
    if (!req.authUser) {
      next(HttpError.unauthorized("Sign in to access this resource."));
      return;
    }
    if (!plans.includes(req.authUser.plan) && req.authUser.role !== "admin") {
      next(HttpError.forbidden("Upgrade to a paid plan to access this feature."));
      return;
    }
    next();
  };

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const csrfProtection: RequestHandler = (req, _res, next) => {
  if (!MUTATING_METHODS.has(req.method)) {
    next();
    return;
  }

  const origin = req.headers.origin;
  if (origin !== undefined) {
    const normalizedOrigin = origin.replace(/\/+$/, "").toLowerCase();
    if (
      !origin ||
      normalizedOrigin === "null" ||
      !authConfig.trustedOrigins.includes(normalizedOrigin)
    ) {
      next(HttpError.forbidden("Request origin is not trusted."));
      return;
    }
  }

  const hasSessionCookie = Boolean(parseCookies(req.headers.cookie)[authConfig.cookieName]);
  const hasBearerHeader = /^Bearer\s+\S+/i.test(req.headers.authorization ?? "");
  if (hasSessionCookie && !hasBearerHeader) {
    const requestedWith = req.headers["x-requested-with"];
    if (requestedWith !== "XMLHttpRequest") {
      next(HttpError.forbidden("Missing CSRF protection header X-Requested-With."));
      return;
    }
  }

  next();
};
