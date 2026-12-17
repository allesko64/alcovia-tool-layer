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
  /** Validates the raw arguments with the tool's schema, then runs the handler. */
  execute(ctx: ToolContext, rawArgs: unknown): unknown;
}

/**
 * Handlers are synchronous on purpose: a check and the change it protects must happen
 * with no `await` in between (11.4).
 */
export function defineTool<S extends z.ZodType>(definition: {
  name: string;
  description: string;
  schema: S;
  handler: (ctx: ToolContext, args: z.output<S>) => unknown;
}): Tool {
  return {
    name: definition.name,
    description: definition.description,
    schema: definition.schema,
    execute(ctx, rawArgs) {
      const parsed = definition.schema.safeParse(rawArgs);
      if (!parsed.success) throw new ToolError("invalid_request", describeIssues(parsed.error));
      return definition.handler(ctx, parsed.data);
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
