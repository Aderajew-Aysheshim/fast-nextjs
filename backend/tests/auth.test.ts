import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import type { Server } from "node:http";
import express from "express";
import type {
  ApiFailure,
  ApiSuccess,
  AuthResult,
  ForgotPasswordResponse,
  MeResponse,
  MessageResponse,
  PublicUser,
  SessionInfo,
  UsersListResponse,
} from "../../shared/types/index";
import { app } from "../src/app";
import { attachAuth, requirePlan } from "../src/auth/middleware";
import { errorHandler, notFoundHandler } from "../src/middlewares/error-handler";

let server: Server;
let baseUrl = "";

beforeAll(async () => {
  server = app.listen(0);
  await new Promise<void>((resolve) => {
    server.once("listening", () => resolve());
  });
  const address = server.address();
  if (address && typeof address === "object") {
    baseUrl = `http://127.0.0.1:${address.port}`;
  }
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

const uniqueEmail = (prefix = "user") => `${prefix}-${randomUUID().slice(0, 8)}@example.com`;

const jsonPost = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });

const register = async (overrides: { email?: string; name?: string; password?: string } = {}) => {
  const res = await jsonPost("/api/auth/register", {
    name: overrides.name ?? "Test User",
    email: overrides.email ?? uniqueEmail(),
    password: overrides.password ?? "StrongPass123!",
  });
  const body = (await res.json()) as ApiSuccess<AuthResult>;
  return { res, body };
};

const cookieFrom = (res: Response): string => {
  const raw = res.headers.get("set-cookie") ?? "";
  return raw.split(";")[0] ?? "";
};

describe("registration & password policy", () => {
  it("registers a user, returns a safe public profile, and sets a hardened cookie", async () => {
    const email = uniqueEmail("New");
    const { res, body } = await register({ email: email.toUpperCase() });

    expect(res.status).toBe(201);
    expect(body.success).toBe(true);
    expect(body.data.user.email).toBe(email.toLowerCase());
    expect(body.data.user.role).toBe("user");
    expect(body.data.user.plan).toBe("free");
    expect(body.data.user.emailVerified).toBe(false);
    expect(body.data.token.length).toBeGreaterThan(20);

    const serialized = JSON.stringify(body);
    expect(serialized.includes("password_hash")).toBe(false);
    expect(serialized.includes("$argon2")).toBe(false);

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("fn_session=");
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie).toContain("SameSite=Lax");
    expect(setCookie).toContain("Path=/");
    expect(setCookie.toLowerCase().includes("domain=")).toBe(false);
  });

  it("rejects weak and common passwords with field-level errors", async () => {
    for (const password of ["short", "password123", "onlyletterspass"]) {
      const res = await jsonPost("/api/auth/register", {
        name: "Weak User",
        email: uniqueEmail(),
        password,
      });
      const body = (await res.json()) as ApiFailure;
      expect(res.status).toBe(400);
      expect(body.errors?.some((e) => e.field === "password")).toBe(true);
    }
  });

  it("rejects duplicate emails case-insensitively", async () => {
    const email = uniqueEmail("dupe");
    await register({ email });
    const { res } = await register({ email: email.toUpperCase() });
    expect(res.status).toBe(409);
  });
});

describe("login, sessions, cookies and bearer tokens", () => {
  it("returns identical 401 errors for wrong password and unknown email", async () => {
    const { body } = await register();
    const wrongPass = await jsonPost("/api/auth/login", {
      email: body.data.user.email,
      password: "WrongPassword999",
    });
    const unknownUser = await jsonPost("/api/auth/login", {
      email: uniqueEmail("ghost"),
      password: "WrongPassword999",
    });
    const b1 = (await wrongPass.json()) as ApiFailure;
    const b2 = (await unknownUser.json()) as ApiFailure;
    expect(wrongPass.status).toBe(401);
    expect(unknownUser.status).toBe(401);
    expect(b1.message).toBe("Invalid email or password");
    expect(b2.message).toBe(b1.message);
  });

  it("authenticates via HttpOnly cookie or Bearer token and revokes immediately on logout", async () => {
    const password = "SessionPass123!";
    const { body } = await register({ password });

    const login = await jsonPost("/api/auth/login", {
      email: body.data.user.email,
      password,
    });
    const rawCookieHeader = login.headers.get("set-cookie") ?? "";
    const sessionCookie = rawCookieHeader.split(";")[0] ?? "";
    const loginBody = (await login.json()) as ApiSuccess<AuthResult>;
    expect(login.status).toBe(200);
    expect(sessionCookie.startsWith("fn_session=")).toBe(true);

    const viaCookie = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie },
    });
    expect(viaCookie.status).toBe(200);
    const cookieMe = (await viaCookie.json()) as ApiSuccess<MeResponse>;
    expect(cookieMe.data.user.email).toBe(body.data.user.email);

    const viaBearer = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.data.token}` },
    });
    expect(viaBearer.status).toBe(200);

    const anonymous = await fetch(`${baseUrl}/api/auth/me`);
    expect(anonymous.status).toBe(401);

    const logout = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: sessionCookie, "X-Requested-With": "XMLHttpRequest" },
    });
    expect(logout.status).toBe(200);
    expect(logout.headers.get("set-cookie")).toContain("Max-Age=0");

    const afterCookie = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: sessionCookie },
    });
    expect(afterCookie.status).toBe(401);

    const afterBearer = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginBody.data.token}` },
    });
    expect(afterBearer.status).toBe(401);
  });
});

describe("CSRF, Origin and CORS protection", () => {
  it("blocks cross-site origins and cookie requests missing the CSRF header", async () => {
    const { res, body } = await register();
    const cookie = cookieFrom(res);

    const evilOrigin = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        Origin: "https://evil.example",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({ name: "Evil", email: uniqueEmail(), age: 22, major: "CS" }),
    });
    expect(evilOrigin.status).toBe(403);

    const nullOrigin = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        Origin: "null",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({ name: "Null", email: uniqueEmail(), age: 22, major: "CS" }),
    });
    expect(nullOrigin.status).toBe(403);

    const noHeader = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        Origin: "http://localhost:5173",
      },
      body: JSON.stringify({ name: "Forged", email: uniqueEmail(), age: 22, major: "CS" }),
    });
    expect(noHeader.status).toBe(403);

    const legitCookie = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookie,
        Origin: "http://localhost:5173",
        "X-Requested-With": "XMLHttpRequest",
      },
      body: JSON.stringify({
        name: "Real User",
        email: uniqueEmail(),
        age: 22,
        major: "CS",
      }),
    });
    expect(legitCookie.status).toBe(201);
    const created = (await legitCookie.json()) as ApiSuccess<{ id: number }>;

    const clean = await fetch(`${baseUrl}/api/students/${created.data.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${body.data.token}` },
    });
    expect(clean.status).toBe(204);

    const bearerNoCsrfHeader = await fetch(`${baseUrl}/api/students`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${body.data.token}`,
      },
      body: JSON.stringify({
        name: "Api Client",
        email: uniqueEmail(),
        age: 25,
        major: "Math",
      }),
    });
    expect(bearerNoCsrfHeader.status).toBe(201);
  });

  it("never reflects untrusted origins in CORS headers and allows trusted origins with credentials", async () => {
    const evilPreflight = await fetch(`${baseUrl}/api/students`, {
      method: "OPTIONS",
      headers: {
        Origin: "https://evil.example",
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(evilPreflight.headers.get("access-control-allow-origin")).not.toBe("https://evil.example");
    expect(evilPreflight.headers.get("access-control-allow-origin")).not.toBe("*");

    const goodPreflight = await fetch(`${baseUrl}/api/students`, {
      method: "OPTIONS",
      headers: {
        Origin: "http://localhost:5173",
        "Access-Control-Request-Method": "POST",
      },
    });
    expect(goodPreflight.headers.get("access-control-allow-origin")).toBe("http://localhost:5173");
    expect(goodPreflight.headers.get("access-control-allow-credentials")).toBe("true");
  });

  it("sends security headers and removes X-Powered-By", async () => {
    const res = await fetch(`${baseUrl}/health`);
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-powered-by")).toBeNull();
    expect(res.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });
});

describe("email verification and password recovery", () => {
  it("verifies email with a single-use expiring token", async () => {
    const { body } = await register();
    const token = body.data.devVerificationToken;
    expect(token).toBeDefined();

    const verify = await jsonPost("/api/auth/verify-email", { token });
    const verifyBody = (await verify.json()) as ApiSuccess<MessageResponse>;
    expect(verify.status).toBe(200);
    expect(verifyBody.data.message).toContain("verified");

    const me = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${body.data.token}` },
    });
    const meBody = (await me.json()) as ApiSuccess<MeResponse>;
    expect(meBody.data.user.emailVerified).toBe(true);

    const reuse = await jsonPost("/api/auth/verify-email", { token });
    expect(reuse.status).toBe(400);
  });

  it("resets password with generic anti-enumeration response, revokes sessions, and burns the token", async () => {
    const originalPassword = "OriginalPass123!";
    const { body } = await register({ password: originalPassword });
    const email = body.data.user.email;

    const sessionA = body.data.token;
    const loginB = await jsonPost("/api/auth/login", { email, password: originalPassword });
    const loginBBody = (await loginB.json()) as ApiSuccess<AuthResult>;
    const sessionB = loginBBody.data.token;

    const unknownRes = await jsonPost("/api/auth/forgot-password", {
      email: uniqueEmail("nobody"),
    });
    const realRes = await jsonPost("/api/auth/forgot-password", { email });
    const unknownBody = (await unknownRes.json()) as ApiSuccess<ForgotPasswordResponse>;
    const realBody = (await realRes.json()) as ApiSuccess<ForgotPasswordResponse>;

    expect(realRes.status).toBe(200);
    expect(unknownBody.data.message).toBe(realBody.data.message);
    expect(unknownBody.data.devResetToken).toBeUndefined();

    const resetToken = realBody.data.devResetToken;
    expect(resetToken).toBeDefined();

    const newPassword = "NewStrongPass987!";
    const reset = await jsonPost("/api/auth/reset-password", {
      token: resetToken,
      password: newPassword,
    });
    expect(reset.status).toBe(200);

    const checkA = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${sessionA}` },
    });
    const checkB = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${sessionB}` },
    });
    expect(checkA.status).toBe(401);
    expect(checkB.status).toBe(401);

    const oldLogin = await jsonPost("/api/auth/login", { email, password: originalPassword });
    expect(oldLogin.status).toBe(401);

    const newLogin = await jsonPost("/api/auth/login", { email, password: newPassword });
    expect(newLogin.status).toBe(200);

    const tokenReuse = await jsonPost("/api/auth/reset-password", {
      token: resetToken,
      password: "AnotherPass123!",
    });
    expect(tokenReuse.status).toBe(400);
  });
});

describe("account security: change password, session management and IDOR", () => {
  it("change-password verifies current password, rotates session token, and kills other sessions", async () => {
    const currentPassword = "CurrentPass123!";
    const nextPassword = "RotatedPass456!";
    const { body } = await register({ password: currentPassword });
    const token1 = body.data.token;

    const secondLogin = await jsonPost("/api/auth/login", {
      email: body.data.user.email,
      password: currentPassword,
    });
    const token2 = ((await secondLogin.json()) as ApiSuccess<AuthResult>).data.token;

    const wrongCurrent = await jsonPost(
      "/api/auth/change-password",
      { currentPassword: "NotMyPassword1", newPassword: nextPassword },
      { Authorization: `Bearer ${token1}` },
    );
    expect(wrongCurrent.status).toBe(400);

    const changed = await jsonPost(
      "/api/auth/change-password",
      { currentPassword, newPassword: nextPassword },
      { Authorization: `Bearer ${token1}` },
    );
    expect(changed.status).toBe(200);
    const changedBody = (await changed.json()) as ApiSuccess<{ message: string; token: string }>;
    const newToken = changedBody.data.token;
    expect(newToken).not.toBe(token1);

    const oldSelf = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token1}` },
    });
    const otherDevice = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token2}` },
    });
    const currentDevice = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${newToken}` },
    });

    expect(oldSelf.status).toBe(401);
    expect(otherDevice.status).toBe(401);
    expect(currentDevice.status).toBe(200);
  });

  it("lists and revokes only the caller's own sessions (IDOR protected)", async () => {
    const { body: userA } = await register();
    const aSecondLogin = await jsonPost("/api/auth/login", {
      email: userA.data.user.email,
      password: "StrongPass123!",
    });
    const aToken2 = ((await aSecondLogin.json()) as ApiSuccess<AuthResult>).data.token;

    const { body: userB } = await register();
    const bToken = userB.data.token;

    const sessionsRes = await fetch(`${baseUrl}/api/auth/sessions`, {
      headers: { Authorization: `Bearer ${userA.data.token}` },
    });
    const sessions = ((await sessionsRes.json()) as ApiSuccess<SessionInfo[]>).data;
    expect(sessions.length).toBe(2);
    expect(sessions.filter((s) => s.current).length).toBe(1);
    expect(sessions[0]).not.toHaveProperty("token_hash");

    const bSessions = (
      (await (
        await fetch(`${baseUrl}/api/auth/sessions`, {
          headers: { Authorization: `Bearer ${bToken}` },
        })
      ).json()) as ApiSuccess<SessionInfo[]>
    ).data;
    const bSessionId = bSessions[0]!.id;

    const stealAttempt = await fetch(`${baseUrl}/api/auth/sessions/${bSessionId}`, {
      method: "DELETE",
      headers: {
        Authorization: `Bearer ${userA.data.token}`,
      },
    });
    expect(stealAttempt.status).toBe(404);

    const bStillValid = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${bToken}` },
    });
    expect(bStillValid.status).toBe(200);

    const otherSession = sessions.find((s) => !s.current)!;
    const revokeOther = await fetch(`${baseUrl}/api/auth/sessions/${otherSession.id}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${userA.data.token}` },
    });
    expect(revokeOther.status).toBe(204);

    const revokedToken = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${aToken2}` },
    });
    expect(revokedToken.status).toBe(401);
  });
});

describe("RBAC and monetization plan guards", () => {
  it("enforces admin-only endpoints and lets admins upgrade user plans", async () => {
    const { body: regular } = await register();
    const forbidden = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${regular.data.token}` },
    });
    expect(forbidden.status).toBe(403);

    const { res: adminRegRes, body: admin } = await register({
      email: "admin-test@fastnextjs.test",
      name: "Super Admin",
    });
    expect(adminRegRes.status).toBe(201);
    expect(admin.data.user.role).toBe("admin");

    const listRes = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Authorization: `Bearer ${admin.data.token}` },
    });
    expect(listRes.status).toBe(200);
    const listBody = (await listRes.json()) as ApiSuccess<UsersListResponse>;
    expect(listBody.data.total).toBeGreaterThan(0);
    expect(JSON.stringify(listBody).includes("password_hash")).toBe(false);

    const upgrade = await fetch(`${baseUrl}/api/admin/users/${regular.data.user.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${admin.data.token}`,
      },
      body: JSON.stringify({ plan: "pro" }),
    });
    expect(upgrade.status).toBe(200);
    const upgraded = (await upgrade.json()) as ApiSuccess<{ user: PublicUser }>;
    expect(upgraded.data.user.plan).toBe("pro");

    const selfDemote = await fetch(`${baseUrl}/api/admin/users/${admin.data.user.id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${admin.data.token}`,
      },
      body: JSON.stringify({ role: "user" }),
    });
    expect(selfDemote.status).toBe(400);

    const mini = express();
    mini.use(attachAuth);
    mini.get("/pro-only", requirePlan("pro"), (_req, res) => {
      res.json({ ok: true });
    });
    mini.use(errorHandler);
    const miniServer = mini.listen(0);
    await new Promise<void>((resolve) => miniServer.once("listening", () => resolve()));
    const addr = miniServer.address();
    const miniBase = addr && typeof addr === "object" ? `http://127.0.0.1:${addr.port}` : "";

    try {
      const freeCheck = await fetch(`${miniBase}/pro-only`, {
        headers: { Authorization: `Bearer ${regular.data.token}` },
      });
      expect(freeCheck.status).toBe(200);

      const { body: freeUser } = await register();
      const freeDenied = await fetch(`${miniBase}/pro-only`, {
        headers: { Authorization: `Bearer ${freeUser.data.token}` },
      });
      expect(freeDenied.status).toBe(403);
    } finally {
      await new Promise<void>((resolve) => miniServer.close(() => resolve()));
    }

    mini.use(notFoundHandler);
  });
});
