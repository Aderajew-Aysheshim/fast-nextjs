import type { ApiFieldError, ApiResponse } from "../../../shared/types/index";

export const API_BASE_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? "").replace(
  /\/+$/,
  "",
);
const BASE_URL = API_BASE_URL;

export class ApiError extends Error {
  readonly status: number;
  readonly errors?: ApiFieldError[];

  constructor(message: string, status: number, errors?: ApiFieldError[]) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

interface RequestOptions extends Omit<RequestInit, "body"> {
  body?: unknown;
}

export const apiRequest = async <T>(
  path: string,
  options: RequestOptions = {},
): Promise<T> => {
  const { body, headers, ...rest } = options;

  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      ...rest,
      credentials: "include",
      headers: {
        "X-Requested-With": "XMLHttpRequest",
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...headers,
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
  } catch {
    throw new ApiError(
      "Cannot reach the backend server. Check your connection and API URL.",
      0,
    );
  }

  if (response.status === 204) {
    return undefined as T;
  }

  let payload: ApiResponse<T> & { retryAfter?: number };
  try {
    payload = (await response.json()) as ApiResponse<T> & { retryAfter?: number };
  } catch {
    throw new ApiError(`Unexpected response from server (${response.status})`, response.status);
  }

  if (!response.ok || !payload.success) {
    let message = !payload.success
      ? payload.message
      : `Request failed with status ${response.status}`;
    if (response.status === 429 && payload.retryAfter) {
      message = `${message} (retry in ${payload.retryAfter}s)`;
    }
    const errors = !payload.success ? payload.errors : undefined;
    throw new ApiError(message, response.status, errors);
  }

  return payload.data;
};
