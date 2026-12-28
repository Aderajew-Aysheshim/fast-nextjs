import type { RequestHandler } from "express";
import { getClientIp, hashToken } from "../auth/crypto";
import { authConfig } from "../auth/config";
import { HttpError } from "../utils/http-error";

export interface RateLimiterOptions {
  windowMs: number;
  limit: number;
  keyPrefix?: string;
  message?: string;
  skipSuccessfulRequests?: boolean;
  trustProxy?: number;
}

export const createRateLimiter = (options: RateLimiterOptions): RequestHandler => {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const trustProxy = options.trustProxy ?? authConfig.trustProxy;
  let lastSweep = Date.now();

  const sweep = (now: number) => {
    for (const [key, entry] of buckets) {
      if (entry.resetAt <= now) buckets.delete(key);
    }
    lastSweep = now;
  };

  return (req, res, next) => {
    const now = Date.now();
    if (now - lastSweep > options.windowMs || buckets.size > 50_000) {
      sweep(now);
    }

    const ip = getClientIp(req, trustProxy);
    const key = `${options.keyPrefix ?? "rl"}:${hashToken(ip).slice(0, 32)}`;

    let entry = buckets.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + options.windowMs };
      buckets.set(key, entry);
    }

    entry.count += 1;
    const remaining = Math.max(0, options.limit - entry.count);
    const resetSeconds = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));

    res.setHeader("RateLimit-Limit", String(options.limit));
    res.setHeader("RateLimit-Remaining", String(remaining));
    res.setHeader("RateLimit-Reset", String(resetSeconds));

    if (options.skipSuccessfulRequests) {
      const countedEntry = entry;
      res.on("finish", () => {
        if (res.statusCode < 400) {
          countedEntry.count = Math.max(0, countedEntry.count - 1);
        }
      });
    }

    if (entry.count > options.limit) {
      res.setHeader("Retry-After", String(resetSeconds));
      next(
        HttpError.tooManyRequests(
          options.message ?? "Too many requests. Please try again later.",
          resetSeconds,
        ),
      );
      return;
    }

    next();
  };
};
