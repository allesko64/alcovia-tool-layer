import { resolveStudent } from "../access";
import { ToolError } from "../errors";
import { toProgressView } from "../views";
import { defineTool } from "./define";
import { describeTool } from "./describe";
import { getProgressResponse } from "./responseSchemas";
import { getProgressArgs } from "./schemas";

export const getProgress = defineTool({
  name: "get_progress",
  description: describeTool({
    does:
      "Returns a student's dated progress entries, oldest first. Each has log_id, student_id, date (YYYY-MM-DD) and " +
      "text. Optionally limited to a date range; 'from' and 'to' are both inclusive.",
    useWhen: "the user asks how a student has been doing, or what was noted on or between certain dates.",
    doNotUseWhen:
      "you want milestones (use get_roadmap) or session times (use list_sessions). An empty list is a normal answer: " +
      "it means there are no entries in that range, not an error. Do not fill the gap with guesses.",
    pass:
      "'student_id' (see the schema for when it can be left out) and optionally 'from' and/or 'to' as YYYY-MM-DD dates.",
    errors: {
      forbidden: "the caller may not see that student. Do not retry with another student_id.",
      not_found: "there is no such student_id.",
      needs_clarification: "the caller has several students and no student_id was given. Ask the user which one, then call again.",
      invalid_request: "a date is not a real YYYY-MM-DD date, 'from' is later than 'to', or an argument is wrong. Fix it and call again.",
    },
  }),
  schema: getProgressArgs,
  response: getProgressResponse,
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
