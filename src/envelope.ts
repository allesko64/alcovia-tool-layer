import type { ErrorCode } from "./errors";

export interface SuccessBody<T> {
  ok: true;
  data: T;
}

export interface FailureBody {
  ok: false;
  error: { code: ErrorCode; message: string };
}

/** The one place a success response is built. It always has exactly `ok` and `data`. */
export function success<T>(data: T): SuccessBody<T> {
  return { ok: true, data };
}

/** The one place a failure response is built. */
export function failure(code: ErrorCode, message: string): FailureBody {
  return { ok: false, error: { code, message } };
}
