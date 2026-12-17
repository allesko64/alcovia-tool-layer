import { resolveStudent } from "../access";
import { now } from "../clock";
import { startMs } from "../data/sessionTime";
import { toSessionView } from "../views";
import { defineTool } from "./define";
import { listSessionsArgs } from "./schemas";

export const listSessions = defineTool({
  name: "list_sessions",
  schema: listSessionsArgs,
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
