import { createHash, randomBytes } from "node:crypto";
import type { Request } from "express";

export const generateToken = (bytes = 32): string => randomBytes(bytes).toString("base64url");

export const hashToken = (token: string): string =>
  createHash("sha256").update(token).digest("hex");

export const getClientIp = (req: Request, trustProxy = 0): string => {
  const socketIp = (req.socket.remoteAddress ?? "unknown").replace(/^::ffff:/, "");
  if (trustProxy <= 0) return socketIp;

  const forwarded = req.headers["x-forwarded-for"];
  const raw = Array.isArray(forwarded) ? forwarded[0] : forwarded;
  if (!raw) return socketIp;

  const parts = raw.split(",").map((part) => part.trim()).filter(Boolean);
  const index = parts.length - 1 - trustProxy;
  if (index < 0) return socketIp;

  return parts[index] ?? socketIp;
};
