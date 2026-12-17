import { appendAction } from "../actionLog";
import { now } from "../clock";
import { ToolError } from "../errors";
import { MAX_RESCHEDULES_PER_MONTH, MIN_NOTICE_HOURS, planReschedule, WINTER_BREAK_LABEL } from "../rules";
import { parseInstant, toIst } from "../time";
import { toSessionView } from "../views";
import { defineTool } from "./define";
import { describeTool } from "./describe";
import { rescheduleSessionResponse } from "./responseSchemas";
import { rescheduleSessionArgs } from "./schemas";

export const rescheduleSession = defineTool({
  name: "reschedule_session",
  description: describeTool({
    does:
      "Moves one scheduled session to a new start time. THIS REALLY CHANGES A FAMILY'S CALENDAR. On success it returns " +
      "the updated session (times in IST).",
    useWhen:
      "the user clearly asks to move a specific session to a specific new time. Get the session_id from list_sessions " +
      "first, and confirm the new time with the user if there is any doubt.",
    doNotUseWhen:
      "the user only asks whether they can reschedule (answer from search_faqs instead); to cancel a session or book a " +
      "new one (there is no tool for that: use escalate_to_coach); or to try different times until one is accepted.",
    pass:
      "'session_id' and 'new_datetime', an ISO 8601 date-time that includes a time zone, for example " +
      "2026-12-28T17:30:00+05:30. A time without a zone is refused. Rules: " +
      `the session must start at least ${MIN_NOTICE_HOURS} hours from now and the new time must also be at least ` +
      `${MIN_NOTICE_HOURS} hours from now; a student can reschedule at most ${MAX_RESCHEDULES_PER_MONTH} sessions per ` +
      `calendar month; there are no sessions from ${WINTER_BREAK_LABEL}; the new time must not overlap another session ` +
      "of the same student; only sessions that are scheduled and still in the future can be moved (not completed, " +
      "cancelled or past ones); a paused student cannot reschedule.",
    errors: {
      invalid_request:
        "the call was refused, either because an argument is wrong (for example no time zone) or because one of the " +
        "rules above would be broken. The message says which. Nothing was changed: tell the user it was NOT moved and why, " +
        "and only offer a new time if the user wants one.",
      forbidden: "the caller may not act for that session's student. Do not retry with another session_id.",
      not_found: "there is no such session_id. Check it with list_sessions.",
    },
  }),
  schema: rescheduleSessionArgs,
  response: rescheduleSessionResponse,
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
