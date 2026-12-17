import { resolveStudent } from "../access";
import { appendAction } from "../actionLog";
import { defineTool } from "./define";
import { logFeedbackArgs } from "./schemas";

export const logFeedback = defineTool({
  name: "log_feedback",
  schema: logFeedbackArgs,
  handler: ({ store, caller }, args) => {
    const student = resolveStudent(store, caller, args.student_id);
    const feedbackId = `FB-${String(store.state.feedbackCreated + 1).padStart(4, "0")}`;

    // Log first. The text is stored as plain text and never acted on.
    appendAction("log_feedback", caller, {
      feedback_id: feedbackId,
      student_id: student.student_id,
      text: args.text,
    });
    store.state.feedbackCreated += 1;

    return { feedback: { feedback_id: feedbackId, student_id: student.student_id } };
  },
});
