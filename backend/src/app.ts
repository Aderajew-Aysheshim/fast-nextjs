import express from "express";
import cors from "cors";
import type { ApiSuccess, HealthStatus } from "../../shared/types/index";
import { authConfig } from "./auth/config";
import { attachAuth, csrfProtection } from "./auth/middleware";
import { adminRouter, authRouter } from "./auth/routes";
import { errorHandler, notFoundHandler } from "./middlewares/error-handler";
import { createRateLimiter } from "./middlewares/rate-limit";
import { requestLogger } from "./middlewares/request-logger";
import { corsOptions, securityHeaders } from "./middlewares/security";
import { billingRouter, billingWebhookHandler } from "./modules/billing/routes";
import notesRouter from "./modules/notes/notes.routes";
import studentsRoutes from "./modules/students/students.routes";
import { registerDocs } from "./utils/swagger";

export const app = express();

app.disable("x-powered-by");
app.set("trust proxy", authConfig.trustProxy);

app.use(securityHeaders);
app.use(cors(corsOptions));
app.use(requestLogger);

app.get("/", (_req, res) => {
  const endpoints = [
    "/health",
    "/api/students",
    "/api/auth",
    "/api/admin/users",
    "/api/billing",
    "/api/notes",
  ];
  if (authConfig.enableDocs) {
    endpoints.push("/docs", "/openapi.json");
  }

  const body: ApiSuccess<{
    name: string;
    version: string;
    endpoints: string[];
  }> = {
    success: true,
    data: {
      name: "FastNextJS API",
      version: "1.0.0",
      endpoints,
    },
  };
  res.json(body);
});

app.get("/health", (_req, res) => {
  const body: ApiSuccess<HealthStatus> = {
    success: true,
    data: {
      status: "ok",
      message: "Backend is running",
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
    },
  };
  res.json(body);
});

registerDocs(app);

app.post(
  "/api/billing/webhook",
  createRateLimiter({
    windowMs: 60_000,
    limit: 100,
    keyPrefix: "billing-webhook",
  }),
  express.raw({ type: "*/*", limit: "200kb" }),
  billingWebhookHandler,
);

app.use(
  "/api",
  createRateLimiter({
    windowMs: authConfig.rateLimits.api.windowMs,
    limit: authConfig.rateLimits.api.limit,
    keyPrefix: "api",
  }),
);
app.use("/api", csrfProtection);
app.use(attachAuth);
app.use(express.json({ limit: "100kb" }));

app.use("/api/auth", authRouter);
app.use("/api/admin", adminRouter);
app.use("/api/billing", billingRouter);
app.use("/api/notes", notesRouter);
app.use("/api/students", studentsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
