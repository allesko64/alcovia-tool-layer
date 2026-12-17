import { z } from "zod";
import { parseDateOnly, parseInstant } from "../time";

/**
 * One strict Zod schema per tool. `strictObject` rejects unknown arguments (D10).
 * Length limits follow D14. The same schemas will feed `GET /tools` (Goal 6).
 */

/** Ids from the model are tidied here, once: `" st003 "` -> `"ST003"` (3.3). */
const id = z.string().max(40).trim().toUpperCase().min(1);

/** Free text: trimmed, must not be empty after trimming, with a length limit. */
const text = (max: number) => z.string().trim().min(1).max(max);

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

export const listStudentsArgs = z.strictObject({
  name: z.string().trim().max(100).optional(),
});

/**
 * `student_id` is optional on every student tool because of D12: if it is missing,
 * a teen means themselves, a parent with one child means that child, and a parent
 * with several children gets `needs_clarification`. That rule is applied in Goal 3.
 */
export const getRoadmapArgs = z.strictObject({
  student_id: id.optional(),
});

export const listSessionsArgs = z.strictObject({
  student_id: id.optional(),
  status: z.enum(["upcoming", "past"]).optional(),
});

export const getProgressArgs = z.strictObject({
  student_id: id.optional(),
  from: isoDate.optional(),
  to: isoDate.optional(),
});

export const searchFaqsArgs = z.strictObject({
  query: text(200),
});

export const rescheduleSessionArgs = z.strictObject({
  session_id: id,
  new_datetime: dateTimeWithZone,
});

export const escalateToCoachArgs = z.strictObject({
  student_id: id.optional(),
  reason: text(100),
  summary: text(2000),
});

export const logFeedbackArgs = z.strictObject({
  student_id: id.optional(),
  text: text(2000),
});
