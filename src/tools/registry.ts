import { resolveStudent } from "../access";
import { defineTool, type Tool, type ToolContext } from "./define";
import { getProgress } from "./getProgress";
import { getRoadmap } from "./getRoadmap";
import { listSessions } from "./listSessions";
import { listStudents } from "./listStudents";
import { searchFaqs } from "./searchFaqs";
import { escalateToCoachArgs, logFeedbackArgs, rescheduleSessionArgs } from "./schemas";

// The three action tools are built in Goal 5. Until then each one validates and returns nothing.
const notBuiltYet = (): Record<string, never> => ({});

/** Placeholder for a student action: does only the access check, which every real handler will start with. */
const accessOnly = (ctx: ToolContext, args: { student_id?: string | undefined }): Record<string, never> => {
  resolveStudent(ctx.store, ctx.caller, args.student_id);
  return {};
};

export const tools: readonly Tool[] = [
  listStudents,
  getRoadmap,
  listSessions,
  getProgress,
  searchFaqs,
  defineTool({ name: "reschedule_session", schema: rescheduleSessionArgs, handler: notBuiltYet }),
  defineTool({ name: "escalate_to_coach", schema: escalateToCoachArgs, handler: accessOnly }),
  defineTool({ name: "log_feedback", schema: logFeedbackArgs, handler: accessOnly }),
];

// A Map, not an object: a tool name like "constructor" must not find anything.
const byName = new Map(tools.map((tool) => [tool.name, tool]));

export function findTool(name: string): Tool | undefined {
  return byName.get(name);
}
