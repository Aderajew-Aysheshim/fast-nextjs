import type { ErrorRequestHandler, RequestHandler } from "express";
import type { ApiFailure } from "../../../shared/types/index";
import { HttpError } from "../utils/http-error";

export const notFoundHandler: RequestHandler = (req, res) => {
  const body: ApiFailure = {
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  };
  res.status(404).json(body);
};

export const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (err instanceof HttpError) {
    const body: ApiFailure = {
      success: false,
      message: err.message,
      ...(err.errors ? { errors: err.errors } : {}),
    };
    res.status(err.statusCode).json(body);
    return;
  }

  if (
    err instanceof SyntaxError &&
    "status" in err &&
    (err as SyntaxError & { status?: number }).status === 400
  ) {
    const body: ApiFailure = {
      success: false,
      message: "Invalid JSON body",
    };
    res.status(400).json(body);
    return;
  }

  console.error("Unhandled error:", err);
  if (res.headersSent) {
    next(err);
    return;
  }
  const body: ApiFailure = {
    success: false,
    message: "Internal server error",
  };
  res.status(500).json(body);
};
