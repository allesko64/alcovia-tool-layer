/** The only four error codes a caller can ever see. */
export const ERROR_CODES = ["forbidden", "not_found", "invalid_request", "needs_clarification"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** HTTP status that goes with each code. The JSON body is what clients should read. */
export const HTTP_STATUS: Record<ErrorCode, number> = {
  forbidden: 403,
  not_found: 404,
  invalid_request: 400,
  needs_clarification: 400,
};

/**
 * Thrown anywhere in the tool pipeline to refuse a call.
 * The message is shown to the model, so it must never contain another person's data.
 */
export class ToolError extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode, message: string) {
    super(message);
    this.name = "ToolError";
    this.code = code;
  }
}
