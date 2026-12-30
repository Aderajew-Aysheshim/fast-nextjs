import { afterAll, beforeAll, describe, expect, it } from "bun:test";
import type { Server } from "node:http";
import express from "express";
import { createRateLimiter } from "../src/middlewares/rate-limit";
import { errorHandler } from "../src/middlewares/error-handler";

let server: Server;
let baseUrl = "";

beforeAll(async () => {
  const mini = express();
  mini.use(express.json());

  mini.get(
    "/limited",
    createRateLimiter({ windowMs: 60_000, limit: 3, keyPrefix: "unit-ip", trustProxy: 0 }),
    (_req, res) => {
      res.json({ ok: true });
    },
  );

  mini.post(
    "/login-sim",
    createRateLimiter({
      windowMs: 60_000,
      limit: 2,
      keyPrefix: "unit-login",
      skipSuccessfulRequests: true,
      trustProxy: 0,
    }),
    (req, res) => {
      if (req.body?.password !== "correct") {
        res.status(401).json({ success: false, message: "Invalid credentials" });
        return;
      }
      res.json({ ok: true });
    },
  );

  mini.get(
    "/proxy",
    createRateLimiter({ windowMs: 60_000, limit: 1, keyPrefix: "unit-proxy", trustProxy: 1 }),
    (_req, res) => {
      res.json({ ok: true });
    },
  );

  mini.use(errorHandler);

  server = mini.listen(0);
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

describe("rate limiter security", () => {
  it("returns 429 with Retry-After and ignores spoofed X-Forwarded-For when trustProxy is 0", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 4; i++) {
      const res = await fetch(`${baseUrl}/limited`, {
        headers: { "X-Forwarded-For": `203.0.113.${i + 1}` },
      });
      statuses.push(res.status);
      if (res.status === 429) {
        expect(res.headers.get("retry-after")).not.toBeNull();
        expect(res.headers.get("ratelimit-limit")).toBe("3");
        const body = (await res.json()) as { success: boolean; retryAfter?: number };
        expect(body.success).toBe(false);
        expect(typeof body.retryAfter).toBe("number");
      }
    }
    expect(statuses).toEqual([200, 200, 200, 429]);
  });

  it("skipSuccessfulRequests only penalizes failures and allows repeated valid logins", async () => {
    for (let i = 0; i < 5; i++) {
      const res = await fetch(`${baseUrl}/login-sim`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password: "correct" }),
      });
      expect(res.status).toBe(200);
    }

    const fail1 = await fetch(`${baseUrl}/login-sim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "wrong" }),
    });
    const fail2 = await fetch(`${baseUrl}/login-sim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "wrong" }),
    });
    const fail3 = await fetch(`${baseUrl}/login-sim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ password: "wrong" }),
    });

    expect(fail1.status).toBe(401);
    expect(fail2.status).toBe(401);
    expect(fail3.status).toBe(429);
  });

  it("distinguishes client IPs when trustProxy is configured for a reverse proxy", async () => {
    const r1 = await fetch(`${baseUrl}/proxy`, {
      headers: { "X-Forwarded-For": "198.51.100.1, 127.0.0.1" },
    });
    const r2 = await fetch(`${baseUrl}/proxy`, {
      headers: { "X-Forwarded-For": "198.51.100.2, 127.0.0.1" },
    });
    const r1Again = await fetch(`${baseUrl}/proxy`, {
      headers: { "X-Forwarded-For": "198.51.100.1, 127.0.0.1" },
    });
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r1Again.status).toBe(429);
  });

  it("ignores spoofed single-entry X-Forwarded-For when shorter than trustProxy + 1", async () => {
    const r1 = await fetch(`${baseUrl}/proxy`, {
      headers: { "X-Forwarded-For": "203.0.113.1" },
    });
    const r2 = await fetch(`${baseUrl}/proxy`, {
      headers: { "X-Forwarded-For": "203.0.113.2" },
    });
    expect(r1.status).toBe(200);
    expect(r2.status).toBe(429);
  });
});
