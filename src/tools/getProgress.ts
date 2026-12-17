import { resolveStudent } from "../access";
import { ToolError } from "../errors";
import { toProgressView } from "../views";
import { defineTool } from "./define";
import { getProgressArgs } from "./schemas";

export const getProgress = defineTool({
  name: "get_progress",
  schema: getProgressArgs,
  handler: ({ store, caller }, args) => {
    const student = resolveStudent(store, caller, args.student_id);
    const { from, to } = args; // both already checked as real YYYY-MM-DD dates

    if (from !== undefined && to !== undefined && from > to) {
      throw new ToolError("invalid_request", '"from" must not be later than "to".');
    }

    // ISO dates sort and compare correctly as plain text. Both ends are inclusive.
    const entries = store.data.progressLogs
      .filter((log) => log.student_id === student.student_id)
      .filter((log) => (from === undefined || log.date >= from) && (to === undefined || log.date <= to))
      .sort((a, b) => a.date.localeCompare(b.date) || a.log_id.localeCompare(b.log_id));

    return { entries: entries.map(toProgressView) };
  },
});
