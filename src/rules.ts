import { requireStudentAccess } from "./access";
import { now } from "./clock";
import { startMs } from "./data/sessionTime";
import type { Store } from "./data/store";
import type { Session, Student } from "./data/types";
import { ToolError } from "./errors";
import type { Caller } from "./identity";
import { istMonth, toIst } from "./time";

/**
 * Business rules for actions, in one place. Source: the FAQs (F016, F017) and decisions D2, D4, D5, D9, D11.
 * Every refusal here is `invalid_request` with a plain message (D2); "not yours" is `forbidden`, "no such session" is `not_found`.
 */

const HOUR_MS = 3_600_000;
export const MIN_NOTICE_HOURS = 12; // F017
export const MAX_RESCHEDULES_PER_MONTH = 3; // F017
/** F016: no sessions from 30 December to 3 January (inclusive), as month-day in IST. */
const WINTER_BREAK_FROM = "12-30";
const WINTER_BREAK_TO = "01-03";
/** The same break, in words, for tool descriptions and messages. Keep in step with the two constants above. */
export const WINTER_BREAK_LABEL = "30 December to 3 January";

function refuse(message: string): never {
  throw new ToolError("invalid_request", message);
}

/** True if this instant falls on a winter-break day (IST calendar date). */
export function isInWinterBreak(epochMs: number): boolean {
  const monthDay = toIst(epochMs).slice(5, 10);
  return monthDay >= WINTER_BREAK_FROM || monthDay <= WINTER_BREAK_TO;
}

/** Two sessions overlap if each starts before the other ends. Back-to-back is not an overlap. */
function overlaps(startA: number, minutesA: number, startB: number, minutesB: number): boolean {
  return startA < startB + minutesB * 60_000 && startB < startA + minutesA * 60_000;
}

function reschedulesThisMonth(store: Store, studentId: string, nowMs: number): number {
  const month = istMonth(nowMs);
  return store.state.reschedules.filter((r) => r.student_id === studentId && istMonth(r.at_ms) === month).length;
}

export interface ReschedulePlan {
  session: Session;
  student: Student;
  oldStartMs: number;
}

/**
 * Runs every reschedule check, in this exact order. The first one that fails decides the error.
 * Changes nothing. Returns what the caller needs to apply the change.
 *
 *  2. session exists               -> not_found
 *  3. caller may act for student   -> forbidden
 *  4. student is not paused        (D11)
 *  5. session is scheduled and in the future (D4, D5)
 *  6. at least 12h before the current start  (F017)
 *  7. new time is in the future and at least 12h from now
 *  8. new time differs from the current time
 *  9. new time is outside the winter break  (F016)
 * 10. new time does not overlap the student's other active sessions
 * 11. fewer than 3 reschedules this month   (F017, D9)
 * (1, valid arguments, was already done by the schema.)
 */
export function planReschedule(store: Store, caller: Caller, sessionId: string, newStartMs: number): ReschedulePlan {
  const nowMs = now().getTime();

  const session = store.data.sessions.find((s) => s.session_id === sessionId);
  if (!session) throw new ToolError("not_found", "No session was found with that session_id.");

  const student = requireStudentAccess(store, caller, session.student_id);

  if (student.status === "paused" || student.status === "withdrawn") {
    refuse(
      student.status === "paused"
        ? "This student's programme is paused, so sessions cannot be rescheduled. They can ask their coach."
        : "This student's programme is withdrawn, so sessions cannot be rescheduled.",
    );
  }

  const oldStartMs = startMs(session);
  if (session.status !== "scheduled") {
    refuse(`Only a scheduled session can be rescheduled. This session is ${session.status}.`);
  }
  if (oldStartMs <= nowMs) {
    refuse("This session has already started or taken place, so it cannot be rescheduled.");
  }

  const noticeMs = MIN_NOTICE_HOURS * HOUR_MS;
  if (oldStartMs - nowMs < noticeMs) {
    refuse(`Sessions need at least ${MIN_NOTICE_HOURS} hours' notice to be rescheduled. This one starts too soon.`);
  }

  if (newStartMs <= nowMs) refuse("The new time is in the past. Choose a future time.");
  if (newStartMs - nowMs < noticeMs) {
    refuse(`The new time must be at least ${MIN_NOTICE_HOURS} hours from now.`);
  }

  if (newStartMs === oldStartMs) refuse("The new time is the same as the current time.");

  const newEndMs = newStartMs + session.duration_min * 60_000;
  // The whole slot must be clear of the break: its first minute and its last minute.
  if (isInWinterBreak(newStartMs) || isInWinterBreak(newEndMs - 1)) {
    refuse(`There are no sessions from ${WINTER_BREAK_LABEL} (winter break). Choose a date outside it.`);
  }

  const clash = store.data.sessions.find(
    (other) =>
      other.student_id === student.student_id &&
      other.session_id !== session.session_id &&
      other.status === "scheduled" &&
      overlaps(newStartMs, session.duration_min, startMs(other), other.duration_min),
  );
  if (clash) {
    refuse(`The new time overlaps another session of this student (${clash.session_id}). Choose a different time.`);
  }

  if (reschedulesThisMonth(store, student.student_id, nowMs) >= MAX_RESCHEDULES_PER_MONTH) {
    refuse(`This student has already used ${MAX_RESCHEDULES_PER_MONTH} reschedules this month, which is the limit.`);
  }

  return { session, student, oldStartMs };
}
