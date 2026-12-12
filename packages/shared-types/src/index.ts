/**
 * @apna11/shared-types — the only allowed web↔api contract share
 * (KB-ENG-REPO module-boundary rules).
 *
 * API error contract — specs/cross-cutting/error-handling.md.
 */

export type ApiError = {
  code: string;
  message: string;
  traceId?: string;
  fieldErrors?: Record<string, string>;
};

export type ApiResult<T> = { ok: true; data: T } | { ok: false; error: ApiError };
