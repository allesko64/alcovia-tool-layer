import type { z } from "zod";
import { resolveStudent } from "../access";
import type { Store } from "../data/store";
import { ToolError } from "../errors";
import type { Caller } from "../identity";
import {
  escalateToCoachArgs,
  getProgressArgs,
  getRoadmapArgs,
  listSessionsArgs,
  listStudentsArgs,
  logFeedbackArgs,
  rescheduleSessionArgs,
  searchFaqsArgs,
} from "./schemas";

export interface ToolContext {
  store: Store;
  caller: Caller;
}

/** A registered tool, with its argument type hidden so all tools fit in one list. */
export interface Tool {
  name: string;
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
  schema: S;
  handler: (ctx: ToolContext, args: z.output<S>) => unknown;
}): Tool {
  return {
    name: definition.name,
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

// Real handlers arrive in Goals 4 and 5. Until then each tool validates and returns nothing.
const notBuiltYet = (): Record<string, never> => ({});

/** Placeholder for a student tool: does only the access check, which every real handler will start with. */
const accessOnly = (ctx: ToolContext, args: { student_id?: string | undefined }): Record<string, never> => {
  resolveStudent(ctx.store, ctx.caller, args.student_id);
  return {};
};

export const tools: readonly Tool[] = [
  defineTool({ name: "list_students", schema: listStudentsArgs, handler: notBuiltYet }),
  defineTool({ name: "get_roadmap", schema: getRoadmapArgs, handler: accessOnly }),
  defineTool({ name: "list_sessions", schema: listSessionsArgs, handler: accessOnly }),
  defineTool({ name: "get_progress", schema: getProgressArgs, handler: accessOnly }),
  defineTool({ name: "search_faqs", schema: searchFaqsArgs, handler: notBuiltYet }),
  defineTool({ name: "reschedule_session", schema: rescheduleSessionArgs, handler: notBuiltYet }),
  defineTool({ name: "escalate_to_coach", schema: escalateToCoachArgs, handler: accessOnly }),
  defineTool({ name: "log_feedback", schema: logFeedbackArgs, handler: accessOnly }),
];

// A Map, not an object: a tool name like "constructor" must not find anything.
const byName = new Map(tools.map((tool) => [tool.name, tool]));

export function findTool(name: string): Tool | undefined {
  return byName.get(name);
}
