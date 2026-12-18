import { z } from "zod";
import { normalizeDateOnly, parseInstant, toIst } from "../time";
import type { Dataset } from "./types";

/**
 * All data cleaning lives here. The files in data/ are never edited.
 * Anything we cannot clean safely throws at startup (fail loudly, never guess).
 */

/** `" st003 "` -> `"ST003"`. Used for every id, in data and in tool arguments (3.3). */
export function normalizeId(value: string): string {
  return value.trim().toUpperCase();
}

/** Trim, collapse inner spaces, and capitalise words that are entirely lowercase (`" aarav khanna"` -> `"Aarav Khanna"`). */
export function cleanName(value: string): string {
  return value
    .trim()
    .split(/\s+/)
    .map((word) => (word === word.toLowerCase() ? word.charAt(0).toUpperCase() + word.slice(1) : word))
    .join(" ");
}

/** Empty or whitespace-only strings become null, at any depth. */
export function blankToNull(value: unknown): unknown {
  if (typeof value === "string") return value.trim() === "" ? null : value;
  if (Array.isArray(value)) return value.map(blankToNull);
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, blankToNull(v)]));
  }
  return value;
}

const id = z.string().transform(normalizeId);
const idList = z.array(id);
const name = z.string().transform(cleanName);

const isoDate = z.string().transform((value, ctx) => {
  const iso = normalizeDateOnly(value);
  if (iso === null) {
    ctx.addIssue({ code: "custom", message: `Unrecognised date: ${value}` });
    return z.NEVER;
  }
  return iso;
});

/** Any stored date-time (UTC or +05:30) becomes IST (D3). */
const istDateTime = z.string().transform((value, ctx) => {
  const ms = parseInstant(value);
  if (ms === null) {
    ctx.addIssue({ code: "custom", message: `Unrecognised date-time: ${value}` });
    return z.NEVER;
  }
  return toIst(ms);
});

const studentSchema = z.object({
  student_id: id,
  name,
  grade: z.number().int(),
  coach_id: id,
  parent_ids: idList,
  status: z.enum(["active", "paused", "withdrawn"]),
  joined_on: isoDate,
  phone: z.string(),
});

const parentSchema = z.object({
  parent_id: id,
  name,
  student_ids: idList,
  phone: z.string(),
  email: z.string(),
});

const coachSchema = z.object({
  coach_id: id,
  name,
  email: z.string(),
  student_ids: idList,
});

const roadmapSchema = z.object({
  student_id: id,
  updated_at: isoDate,
  goals: z.array(
    z.object({
      goal_id: z.string(),
      title: z.string(),
      milestones: z.array(
        z.object({
          milestone_id: z.string(),
          title: z.string(),
          status: z.enum(["done", "in_progress", "not_started"]),
          due_date: isoDate,
        }),
      ),
    }),
  ),
});

const sessionSchema = z.object({
  session_id: id,
  student_id: id,
  mentor_id: z.string(),
  mentor_name: z.string(),
  type: z.string(),
  start: istDateTime,
  duration_min: z.number().int(),
  status: z.enum(["scheduled", "completed", "cancelled"]),
  internal_note: z.string().nullable(),
  summary_for_family: z.string().nullable(),
});

const progressLogSchema = z.object({
  log_id: id,
  student_id: id,
  // A missing or blank date cannot be cleaned into a real day, so the row is dropped below.
  date: z.union([isoDate, z.null()]),
  text: z.string(),
  // Staff-only field; never returned. Missing, null or blank is fine.
  logged_by: z
    .union([z.string(), z.null()])
    .optional()
    .transform((value) => (value && value.trim() !== "" ? normalizeId(value) : "")),
});

const faqSchema = z.object({
  faq_id: id,
  question: z.string(),
  answer: z.string(),
  category: z.string(),
  updated_at: isoDate,
  audience: z.enum(["all", "internal"]),
});

/** Keeps the first record for each key. Files can contain the same record twice (e.g. S057). */
function dedupeBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

export interface RawFiles {
  students: unknown;
  parents: unknown;
  coaches: unknown;
  roadmaps: unknown;
  sessions: unknown;
  progressLogs: unknown;
  faqs: unknown;
}

export function cleanDataset(raw: RawFiles): Dataset {
  const parse = <S extends z.ZodType>(schema: S, value: unknown): z.output<S>[] =>
    z.array(schema).parse(blankToNull(value));

  return {
    students: parse(studentSchema, raw.students),
    parents: parse(parentSchema, raw.parents),
    coaches: parse(coachSchema, raw.coaches),
    roadmaps: parse(roadmapSchema, raw.roadmaps),
    sessions: dedupeBy(parse(sessionSchema, raw.sessions), (s) => s.session_id),
    progressLogs: dedupeBy(
      parse(progressLogSchema, raw.progressLogs).filter(
        (log): log is typeof log & { date: string } => log.date !== null,
      ),
      (l) => l.log_id,
    ),
    faqs: parse(faqSchema, raw.faqs),
  };
}
