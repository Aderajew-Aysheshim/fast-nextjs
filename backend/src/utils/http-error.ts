import type { ApiFieldError } from "../../../shared/types/index";

export class HttpError extends Error {
  readonly statusCode: number;
  readonly errors?: ApiFieldError[];

  constructor(statusCode: number, message: string, errors?: ApiFieldError[]) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
    this.errors = errors;
  }

  static badRequest(message: string, errors?: ApiFieldError[]) {
    return new HttpError(400, message, errors);
  }

  static notFound(message = "Resource not found") {
    return new HttpError(404, message);
  }

  static conflict(message: string) {
    return new HttpError(409, message);
  }
}
