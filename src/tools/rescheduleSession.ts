import { appendAction } from "../actionLog";
import { now } from "../clock";
import { ToolError } from "../errors";
import { planReschedule } from "../rules";
import { parseInstant, toIst } from "../time";
import { toSessionView } from "../views";
import { defineTool } from "./define";
import { rescheduleSessionArgs } from "./schemas";

export const rescheduleSession = defineTool({
  name: "reschedule_session",
  schema: rescheduleSessionArgs,
  handler: ({ store, caller }, args) => {
    const newStartMs = parseInstant(args.new_datetime);
    if (newStartMs === null) throw new ToolError("invalid_request", '"new_datetime" is not a valid date-time.');

    // 1. Check everything. Nothing has changed yet.
    const { session, student, oldStartMs } = planReschedule(store, caller, args.session_id, newStartMs);
    const newStart = toIst(newStartMs);

    // 2. Write the log line. If this throws, the change below never happens.
    appendAction("reschedule_session", caller, {
      session_id: session.session_id,
      student_id: student.student_id,
      old_start: toIst(oldStartMs),
      new_start: newStart,
    });

    // 3. Apply. No `await` between the checks and here, so two calls can never both pass the same check.
    session.start = newStart;
    store.state.reschedules.push({ student_id: student.student_id, at_ms: now().getTime() });

    return { session: toSessionView(session) };
  },
});
