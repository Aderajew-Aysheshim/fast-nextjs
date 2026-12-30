const parseList = (value: string | undefined): string[] =>
  (value ?? "")
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

const parseIntEnv = (value: string | undefined, fallback: number): number => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : fallback;
};

const DEFAULT_ORIGINS = [
  "http://localhost:5173",
  "http://127.0.0.1:5173",
  "http://localhost:8080",
  "http://localhost:3000",
];

const isProduction = process.env.NODE_ENV === "production";

const buildTrustedOrigins = (): string[] => {
  const configured = parseList(process.env.CORS_ORIGIN).filter((origin) => origin !== "*");
  if (process.env.CORS_ORIGIN?.includes("*")) {
    console.warn("[security] CORS_ORIGIN='*' is ignored because credentialed cookies require explicit origins.");
  }
  const defaults = isProduction ? [] : DEFAULT_ORIGINS;
  const merged = new Set(
    [...defaults, ...configured].map((o) => o.replace(/\/+$/, "").toLowerCase()),
  );
  return [...merged];
};
const cookieSecure = process.env.COOKIE_SECURE
  ? process.env.COOKIE_SECURE === "true"
  : isProduction;

export const authConfig = {
  isProduction,
  isTest: process.env.NODE_ENV === "test",
  nodeEnv: process.env.NODE_ENV ?? "development",
  trustedOrigins: buildTrustedOrigins(),
  appUrl: (process.env.APP_URL || "http://localhost:5173").replace(/\/+$/, ""),
  cookieSecure,
  cookieName:
    process.env.SESSION_COOKIE_NAME ?? (cookieSecure ? "__Host-fn_session" : "fn_session"),
  sessionTtlMs: parseIntEnv(process.env.SESSION_TTL_HOURS, 24 * 7) * 60 * 60 * 1000,
  rememberMeTtlMs: parseIntEnv(process.env.REMEMBER_ME_TTL_DAYS, 30) * 24 * 60 * 60 * 1000,
  databasePath: process.env.DATABASE_PATH ?? "./data/fastnextjs.sqlite",
  adminEmails: parseList(process.env.ADMIN_EMAILS).map((email) => email.toLowerCase()),
  firstUserAdmin: process.env.FIRST_USER_ADMIN === "true",
  seedDemoAdmin:
    !isProduction && !process.env.NODE_ENV?.startsWith("test")
      ? process.env.SEED_DEMO_ADMIN !== "false"
      : process.env.SEED_DEMO_ADMIN === "true" && !isProduction,
  demoAdminEmail: (process.env.DEMO_ADMIN_EMAIL ?? "admin@fastnextjs.dev").toLowerCase(),
  demoAdminPassword: process.env.DEMO_ADMIN_PASSWORD ?? "Admin12345!",
  exposeDevTokens: isProduction ? false : process.env.EXPOSE_DEV_TOKENS !== "false",
  enableDocs: process.env.ENABLE_DOCS !== "false",
  trustProxy: parseIntEnv(process.env.TRUST_PROXY, 0),
  resendApiKey: process.env.RESEND_API_KEY ?? "",
  emailFrom: process.env.EMAIL_FROM || "FastNextJS <onboarding@resend.dev>",
  passwordMinLength: 10,
  passwordMaxLength: 128,
  sessionCleanupIntervalMs: 60 * 60 * 1000,
  rateLimits: {
    api: {
      windowMs: 60_000,
      limit: parseIntEnv(process.env.API_RATE_LIMIT_MAX, 300),
    },
    auth: {
      windowMs: 15 * 60_000,
      limit: parseIntEnv(process.env.AUTH_RATE_LIMIT_MAX, 60),
    },
    login: {
      windowMs: 10 * 60_000,
      limit: parseIntEnv(process.env.LOGIN_RATE_LIMIT_MAX, 10),
    },
    passwordReset: {
      windowMs: 15 * 60_000,
      limit: parseIntEnv(process.env.PASSWORD_RESET_RATE_LIMIT_MAX, 10),
    },
  },
} as const;
