import type { z } from "zod";
import type { Store } from "../data/store";
import { ToolError } from "../errors";
import type { Caller } from "../identity";

export interface ToolContext {
  store: Store;
  caller: Caller;
}

/** A registered tool, with its argument type hidden so all tools fit in one list. */
export interface Tool {
  name: string;
  /** What a model reads in `GET /tools` to decide when and how to call this tool. */
  description: string;
  schema: z.ZodType;
  /** Strict schema for the `data` this tool returns. An answer that does not fit it is never sent. */
  response: z.ZodType;
  /** Validates the raw arguments with the tool's schema, runs the handler, then checks the answer. */
  execute(ctx: ToolContext, rawArgs: unknown): unknown;
}

/**
 * Handlers are synchronous on purpose: a check and the change it protects must happen
 * with no `await` in between (11.4).
 */
export function defineTool<S extends z.ZodType, R extends z.ZodType>(definition: {
  name: string;
  description: string;
  schema: S;
  /** Strict schema of the returned data (11.1). */
  response: R;
  handler: (ctx: ToolContext, args: z.output<S>) => unknown;
}): Tool {
  return {
    name: definition.name,
    description: definition.description,
    schema: definition.schema,
    response: definition.response,
    execute(ctx, rawArgs) {
      const parsed = definition.schema.safeParse(rawArgs);
      if (!parsed.success) throw new ToolError("invalid_request", describeIssues(parsed.error));
      const data = definition.handler(ctx, parsed.data);

      // The answer must match the strict response schema. If it does not, this is a bug in the service, not
      // a mistake by the caller: throw a plain Error so the global handler sends the generic answer (D13)
      // and the unchecked data never leaves. Only the field names are logged, never any values.
      const checked = definition.response.safeParse(data);
      if (!checked.success) {
        const where = checked.error.issues.map((issue) => `${issue.code} at ${issue.path.join(".") || "(root)"}`);
        throw new Error(`Response of "${definition.name}" broke its schema: ${where.join("; ")}`);
      }
      return checked.data;
    },
  };
}

/**
 * Turns Zod issues into a message for the model. It names the argument and the problem,
 * and never repeats the value that was sent.
 */
export function describeIssues(error: z.ZodError): string {
  const lines = error.issues.map((issue) => {
    const where = issue.path.length > 0 ? `"${issue.path.join(".")}"` : "arguments";
    return `${where}: ${issue.message}`;
  });
  return `Invalid arguments. ${lines.join("; ")}`;
}
