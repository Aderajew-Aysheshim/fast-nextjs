import { authConfig } from "./config";

export const parseCookies = (header: string | undefined): Record<string, string> => {
  const result: Record<string, string> = {};
  if (!header) return result;

  for (const part of header.split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      result[key] = decodeURIComponent(rawValue);
    } catch {
      result[key] = rawValue;
    }
  }
  return result;
};

export const buildSessionCookie = (token: string, maxAgeSeconds: number): string => {
  const parts = [
    `${authConfig.cookieName}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Lax",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
  ];
  if (authConfig.cookieSecure) parts.push("Secure");
  return parts.join("; ");
};

export const buildClearSessionCookie = (): string => buildSessionCookie("", 0);
