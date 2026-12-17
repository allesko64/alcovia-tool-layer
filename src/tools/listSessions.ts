import { resolveStudent } from "../access";
import { now } from "../clock";
import { startMs } from "../data/sessionTime";
import { toSessionView } from "../views";
import { defineTool } from "./define";
import { describeTool } from "./describe";
import { listSessionsResponse } from "./responseSchemas";
import { listSessionsArgs } from "./schemas";

export const listSessions = defineTool({
  name: "list_sessions",
  description: describeTool({
    does:
      "Lists a student's mentor sessions, earliest first. Each has session_id, type, mentor_name, start (always in " +
      "IST, +05:30), duration_min, status ('scheduled', 'completed' or 'cancelled') and summary (a short note for the " +
      "family, or null when there is none).",
    useWhen:
      "the user asks when the next session is, what happened in a past session, or you need the session_id for " +
      "reschedule_session. Use status 'upcoming' for sessions that are scheduled and have not started, 'past' for " +
      "sessions that have already started.",
    doNotUseWhen:
      "you want goals (use get_roadmap) or progress notes (use get_progress). Cancelled sessions only appear when " +
      "status is left out. A session can say 'scheduled' and still be in the past because its status was never " +
      "updated: go by the start time, and report the status exactly as given.",
    pass: "'student_id' (see the schema for when it can be left out) and optionally 'status': 'upcoming' or 'past'.",
    errors: {
      forbidden: "the caller may not see that student. Do not retry with another student_id.",
      not_found: "there is no such student_id.",
      needs_clarification: "the caller has several students and no student_id was given. Ask the user which one, then call again.",
      invalid_request: "an argument is wrong, for example status is not 'upcoming' or 'past'. Fix it and call again.",
    },
  }),
  schema: listSessionsArgs,
  response: listSessionsResponse,
  handler: ({ store, caller }, args) => {
    const student = resolveStudent(store, caller, args.student_id);
    const nowMs = now().getTime();

    const sessions = store.data.sessions
      .filter((s) => s.student_id === student.student_id)
      .map((session) => ({ session, ms: startMs(session) }))
      .filter(({ session, ms }) => {
        // upcoming: still scheduled and starting now or later. A cancelled session is never upcoming (D5).
        if (args.status === "upcoming") return session.status === "scheduled" && ms >= nowMs;
        // past: started before now, whatever its stored status (so S006 counts as past, D4).
        if (args.status === "past") return ms < nowMs;
        return true;
      })
      .sort((a, b) => a.ms - b.ms || a.session.session_id.localeCompare(b.session.session_id));

    return { sessions: sessions.map(({ session }) => toSessionView(session)) };
  },
});
