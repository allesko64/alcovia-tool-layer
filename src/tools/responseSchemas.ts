import { z } from "zod";

/**
 * One STRICT Zod schema per tool for the `data` it returns (11.1).
 *
 * `defineTool` checks every answer against its schema before it is sent. `strictObject` fails on any
 * field that is not listed here, so if a handler ever returned a whole record by mistake (with a phone number
 * or an internal note), the answer would be refused instead of sent.
 */

const studentView = z.strictObject({
  student_id: z.string(),
  name: z.string(),
  grade: z.number().int(),
  coach_id: z.string(),
  status: z.enum(["active", "paused", "withdrawn"]),
});

const milestoneView = z.strictObject({
  milestone_id: z.string(),
  title: z.string(),
  status: z.enum(["done", "in_progress", "not_started"]),
  due_date: z.string(),
});

const goalView = z.strictObject({
  goal_id: z.string(),
  title: z.string(),
  milestones: z.array(milestoneView),
});

const sessionView = z.strictObject({
  session_id: z.string(),
  student_id: z.string(),
  type: z.string(),
  mentor_name: z.string(),
  start: z.string(),
  duration_min: z.number().int(),
  status: z.enum(["scheduled", "completed", "cancelled"]),
  summary: z.string().nullable(),
});

const progressView = z.strictObject({
  log_id: z.string(),
  student_id: z.string(),
  date: z.string(),
  text: z.string(),
});

const faqView = z.strictObject({
  faq_id: z.string(),
  question: z.string(),
  answer: z.string(),
  updated_at: z.string(),
});

export const listStudentsResponse = z.strictObject({ students: z.array(studentView) });

export const getRoadmapResponse = z.strictObject({
  student_id: z.string(),
  updated_at: z.string(),
  goals: z.array(goalView),
});

export const listSessionsResponse = z.strictObject({ sessions: z.array(sessionView) });

export const getProgressResponse = z.strictObject({ entries: z.array(progressView) });

export const searchFaqsResponse = z.strictObject({ results: z.array(faqView) });

export const rescheduleSessionResponse = z.strictObject({ session: sessionView });

export const escalateToCoachResponse = z.strictObject({
  task: z.strictObject({
    task_id: z.string(),
    student_id: z.string(),
    coach_id: z.string(),
    reason: z.string(),
  }),
});

export const logFeedbackResponse = z.strictObject({
  feedback: z.strictObject({
    feedback_id: z.string(),
    student_id: z.string(),
  }),
});
