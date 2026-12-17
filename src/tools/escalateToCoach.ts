import { resolveStudent } from "../access";
import { appendAction } from "../actionLog";
import { ToolError } from "../errors";
import { defineTool } from "./define";
import { describeTool } from "./describe";
import { escalateToCoachResponse } from "./responseSchemas";
import { escalateToCoachArgs } from "./schemas";

export const escalateToCoach = defineTool({
  name: "escalate_to_coach",
  description: describeTool({
    does:
      "Creates a task for the student's own coach so that a person follows up. It only records the request: nothing is " +
      "sent to anyone and no reply or time is promised. Returns task_id, student_id, coach_id and reason.",
    useWhen:
      "the user needs something only a person can do or decide: a mentor change, a complaint that needs action, cancelling " +
      "a session, a payment or refund matter, anything the other tools cannot do, or the user asks to speak to the coach.",
    doNotUseWhen:
      "another tool can answer or do it (rescheduling, FAQs, sessions, progress), or you would be creating a second task " +
      "for a request that already has one. Do not add anything the user did not say.",
    pass:
      "'reason' (a short label, up to 100 characters), 'summary' (what the coach needs to know, up to 2000 characters) " +
      "and 'student_id' (see the schema for when it can be left out).",
    errors: {
      forbidden: "the caller may not act for that student. Nothing was created. Do not retry with another student_id.",
      not_found: "there is no such student_id.",
      needs_clarification: "the caller has several students and no student_id was given. Ask the user which one, then call again.",
      invalid_request: "reason or summary is empty, too long or missing, or an argument is unknown. Nothing was created. Fix it and call again.",
    },
  }),
  schema: escalateToCoachArgs,
  response: escalateToCoachResponse,
  handler: ({ store, caller }, args) => {
    const student = resolveStudent(store, caller, args.student_id);

    // The task goes to the student's own coach, and that coach must really exist.
    const coach = store.data.coaches.find((c) => c.coach_id === student.coach_id);
    if (!coach) {
      throw new ToolError("invalid_request", "This student has no coach assigned, so a task cannot be created.");
    }

    const taskId = `T-${String(store.state.tasksCreated + 1).padStart(4, "0")}`;

    // Log first. If the write fails, no id is used up and nothing is created.
    // The summary is stored as plain text. Nothing in it is ever acted on.
    appendAction("escalate_to_coach", caller, {
      task_id: taskId,
      student_id: student.student_id,
      coach_id: coach.coach_id,
      reason: args.reason,
      summary: args.summary,
    });
    store.state.tasksCreated += 1;

    return {
      task: {
        task_id: taskId,
        student_id: student.student_id,
        coach_id: coach.coach_id,
        reason: args.reason,
      },
    };
  },
});
