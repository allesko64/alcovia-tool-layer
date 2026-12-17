import { resolveStudent } from "../access";
import { appendAction } from "../actionLog";
import { ToolError } from "../errors";
import { defineTool } from "./define";
import { escalateToCoachArgs } from "./schemas";

export const escalateToCoach = defineTool({
  name: "escalate_to_coach",
  schema: escalateToCoachArgs,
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
