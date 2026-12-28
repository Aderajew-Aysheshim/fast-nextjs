import { hashToken } from "./crypto";

type AuditMetaValue = string | number | boolean | undefined;

const fingerprint = (value: string | undefined): string | undefined =>
  value ? hashToken(value).slice(0, 12) : undefined;

export const auditLog = (
  event: string,
  meta: {
    userId?: string;
    ip?: string;
    email?: string;
    reason?: string;
    [key: string]: AuditMetaValue;
  } = {},
): void => {
  const { ip, email, ...rest } = meta;
  const entry = {
    ts: new Date().toISOString(),
    level: event.includes("failed") || event.includes("blocked") ? "warn" : "info",
    category: "security",
    event,
    ...rest,
    ...(email ? { emailHash: fingerprint(email) } : {}),
    ...(ip ? { ipHash: fingerprint(ip) } : {}),
  };
  console.log(JSON.stringify(entry));
};
