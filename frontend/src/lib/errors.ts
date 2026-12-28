import type { ApiFieldError } from "../../../shared/types/index";

export const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : "An unexpected error occurred";

export const getFieldError = (
  errors: ApiFieldError[] | undefined,
  field: string,
): string | undefined => errors?.find((entry) => entry.field === field)?.message;
