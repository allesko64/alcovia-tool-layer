import type { Store } from "./data/store";
import { failure, success, type FailureBody, type SuccessBody } from "./envelope";
import { HTTP_STATUS, ToolError } from "./errors";
import { requestEnvelopeSchema, resolveCaller } from "./identity";
import { describeIssues } from "./tools/define";
import { findTool } from "./tools/registry";

export interface DispatchResult {
  status: number;
  body: SuccessBody<unknown> | FailureBody;
}

/**
 * The single path every tool call takes. Each step either refuses the call or lets it move on:
 *   1. tool exists          -> not_found
 *   2. request envelope     -> invalid_request
 *   3. caller is real       -> forbidden
 *   4. arguments are valid  -> invalid_request   (inside tool.execute)
 *   5. run the tool         -> data, or a ToolError
 */
export function dispatch(store: Store, toolName: string, body: unknown): DispatchResult {
  try {
    const tool = findTool(toolName);
    if (!tool) throw new ToolError("not_found", "There is no tool with that name. See GET /tools for the list.");

    const envelope = requestEnvelopeSchema.safeParse(body);
    if (!envelope.success) {
      throw new ToolError(
        "invalid_request",
        `Invalid request. Send JSON with caller_id (text), role (teen, parent or coach) and args (an object). ${describeIssues(envelope.error)}`,
      );
    }

    const caller = resolveCaller(store, envelope.data.caller_id, envelope.data.role);
    const data = tool.execute({ store, caller }, envelope.data.args);
    return { status: 200, body: success(data) };
  } catch (error) {
    if (error instanceof ToolError) {
      return { status: HTTP_STATUS[error.code], body: failure(error.code, error.message) };
    }
    throw error; // Unexpected: the global error handler turns it into a safe generic answer.
  }
}
