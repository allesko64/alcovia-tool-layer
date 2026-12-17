import { z } from "zod";
import { parseDateOnly, parseInstant } from "../time";

/**
 * One strict Zod schema per tool. `strictObject` rejects unknown arguments (D10).
 * Length limits follow D14. These same schemas feed `GET /tools`, so the `.describe()` texts
 * below are what a model reads for each argument.
 */

/**
 * Control characters (the null byte, escape, bell and so on) are never real text, and they can confuse logs and
 * other programs (11.5). Tab, line feed and carriage return are allowed in free text, because feedback may have line breaks.
 */
const CONTROL_ANY = /[\u0000-\u001F\u007F]/;
const CONTROL_EXCEPT_WHITESPACE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;
const NO_CONTROL = "must not contain control characters";

/** Ids from the model are tidied here, once: `" st003 "` -> `"ST003"` (3.3). */
const id = z
  .string()
  .max(40)
  .trim()
  .toUpperCase()
  .min(1)
  .refine((value) => !CONTROL_ANY.test(value), NO_CONTROL);

/** Free text: trimmed, must not be empty after trimming, with a length limit and no control characters. */
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => !CONTROL_EXCEPT_WHITESPACE.test(value), NO_CONTROL);

const isoDate = z
  .string()
  .max(40)
  .refine((value) => parseDateOnly(value) !== null, "must be a real date in YYYY-MM-DD format");

const dateTimeWithZone = z
  .string()
  .max(60)
  .refine(
    (value) => parseInstant(value) !== null,
    "must be a real ISO 8601 date-time that includes a time zone, e.g. 2026-12-28T17:30:00+05:30",
  );

/**
 * `student_id` is optional on every student tool because of D12: if it is missing,
 * a teen means themselves, a parent or coach with exactly one student means that student, and
 * anyone with several students gets `needs_clarification`.
 */
const studentId = id
  .optional()
  .describe(
    "The student this is about, for example ST003. Leave it out only when the caller is a teen (means themselves) " +
      "or has exactly one student. If the caller has several students and it is left out, the tool answers " +
      "needs_clarification and you must ask the user which student they mean.",
  );

export const listStudentsArgs = z.strictObject({
  name: z
    .string()
    .trim()
    .max(100)
    .refine((value) => !CONTROL_EXCEPT_WHITESPACE.test(value), NO_CONTROL)
    .optional()
    .describe(
      "Optional. Part of a student's name to filter by, for example 'aarav'. Ignores upper/lower case and spaces. " +
        "Leave it out to list every student the caller can act for.",
    ),
});

export const getRoadmapArgs = z.strictObject({
  student_id: studentId,
});

export const listSessionsArgs = z.strictObject({
  student_id: studentId,
  status: z
    .enum(["upcoming", "past"])
    .optional()
    .describe(
      "Optional. 'upcoming' = scheduled sessions that have not started yet. 'past' = sessions that have already started. " +
        "Leave it out to get every session, including cancelled ones.",
    ),
});

export const getProgressArgs = z.strictObject({
  student_id: studentId,
  from: isoDate
    .optional()
    .describe("Optional. First day to include, as YYYY-MM-DD, for example 2026-11-01. Inclusive."),
  to: isoDate
    .optional()
    .describe("Optional. Last day to include, as YYYY-MM-DD, for example 2026-12-21. Inclusive. Must not be before 'from'."),
});

export const searchFaqsArgs = z.strictObject({
  query: text(200).describe(
    "What the user wants to know, in plain words, for example 'how long is a mentor session'. Required, 1 to 200 characters.",
  ),
});

export const rescheduleSessionArgs = z.strictObject({
  session_id: id.describe("The session to move, for example S005. Get it from list_sessions. Required."),
  new_datetime: dateTimeWithZone.describe(
    "The new start time as an ISO 8601 date-time that INCLUDES a time zone, for example 2026-12-28T17:30:00+05:30 " +
      "or 2026-12-28T12:00:00Z. A time without a zone (2026-12-28T17:30) is refused. Required.",
  ),
});

export const escalateToCoachArgs = z.strictObject({
  student_id: studentId,
  reason: text(100).describe(
    "A short label for why this needs the coach, for example 'mentor_change' or 'complaint'. Required, up to 100 characters.",
  ),
  summary: text(2000).describe(
    "What the coach needs to know, in plain words, written from what the user actually said. Required, up to 2000 characters.",
  ),
});

export const logFeedbackArgs = z.strictObject({
  student_id: studentId,
  text: text(2000).describe(
    "The feedback or complaint, in the user's own words. Required, up to 2000 characters.",
  ),
});
