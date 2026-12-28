import type { ApiFieldError } from "../../../shared/types/index";
import type { ApiFailure } from "../../../shared/types/index";

export interface HttpFailure extends ApiFailure {
  retryAfter?: number;
}

export class HttpError extends Error {
  readonly statusCode: number;
  readonly errors?: ApiFieldError[];
  readonly retryAfter?: number;

  constructor(statusCode: number, message: string, errors?: ApiFieldError[], retryAfter?: number) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.errors = errors;
    this.retryAfter = retryAfter;
  }

  static badRequest(message: string, errors?: ApiFieldError[]) {
    return new HttpError(400, message, errors);
  }

  static unauthorized(message = "Authentication required") {
    return new HttpError(401, message);
  }

  static forbidden(message = "Forbidden") {
    return new HttpError(403, message);
  }

  static notFound(message = "Resource not found") {
    return new HttpError(404, message);
  }

  static conflict(message: string) {
    return new HttpError(409, message);
  }

  static tooManyRequests(message = "Too many requests. Please try again later.", retryAfter?: number) {
    return new HttpError(429, message, undefined, retryAfter);
  }
}
