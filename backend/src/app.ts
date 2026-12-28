import express from "express";
import cors from "cors";
import type { ApiSuccess, HealthStatus } from "../../shared/types/index";
import { errorHandler, notFoundHandler } from "./middlewares/error-handler";
import { requestLogger } from "./middlewares/request-logger";
import studentsRoutes from "./modules/students/students.routes";

export const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(",") : true,
  }),
);
app.use(express.json());
app.use(requestLogger);

app.get("/", (_req, res) => {
  const body: ApiSuccess<{
    name: string;
    version: string;
    endpoints: string[];
  }> = {
    success: true,
    data: {
      name: "Full Stack TypeScript Starter Kit API",
      version: "1.0.0",
      endpoints: ["/health", "/api/students"],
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

app.use("/api/students", studentsRoutes);

app.use(notFoundHandler);
app.use(errorHandler);
