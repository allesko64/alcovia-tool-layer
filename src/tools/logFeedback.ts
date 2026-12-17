import { resolveStudent } from "../access";
import { appendAction } from "../actionLog";
import { defineTool } from "./define";
import { describeTool } from "./describe";
import { logFeedbackResponse } from "./responseSchemas";
import { logFeedbackArgs } from "./schemas";

export const logFeedback = defineTool({
  name: "log_feedback",
  description: describeTool({
    does:
      "Records feedback or a complaint from the user about the programme, a session or a mentor, for the team to read. " +
      "It only saves the text: nothing is sent to anyone and no reply is promised. Returns feedback_id and student_id.",
    useWhen: "the user wants to give feedback or make a complaint and nothing needs to be done straight away.",
    doNotUseWhen:
      "the user needs a person to act or reply (use escalate_to_coach), or wants something changed. Do not record " +
      "words the user did not say.",
    pass: "'text' (the feedback in the user's own words, up to 2000 characters) and 'student_id' (see the schema for when it can be left out).",
    errors: {
      forbidden: "the caller may not act for that student. Nothing was saved. Do not retry with another student_id.",
      not_found: "there is no such student_id.",
      needs_clarification: "the caller has several students and no student_id was given. Ask the user which one, then call again.",
      invalid_request: "text is empty, too long or missing, or an argument is unknown. Nothing was saved. Fix it and call again.",
    },
  }),
  schema: logFeedbackArgs,
  response: logFeedbackResponse,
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
