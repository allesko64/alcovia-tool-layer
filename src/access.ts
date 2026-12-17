import type { Store } from "./data/store";
import type { Student } from "./data/types";
import { ToolError } from "./errors";
import type { Caller, Role } from "./identity";

/**
 * THE access rules. Every tool goes through this file, so privacy is decided in one place.
 *
 *  - teen:   only themselves.
 *  - parent: only linked children, and both files must agree
 *            (students.json parent_ids AND parents.json student_ids).
 *  - coach:  only assigned students, and both files must agree
 *            (students.json coach_id AND coaches.json student_ids).
 *
 * If the two files disagree, the answer is no (fail closed).
 */
export function canAccessStudent(store: Store, caller: Caller, studentId: string): boolean {
  const { students, parents, coaches } = store.data;
  const student = students.find((s) => s.student_id === studentId);
  if (!student) return false;

  switch (caller.role) {
    case "teen":
      return student.student_id === caller.id;
    case "parent": {
      const parent = parents.find((p) => p.parent_id === caller.id);
      return (
        parent !== undefined &&
        student.parent_ids.includes(parent.parent_id) &&
        parent.student_ids.includes(student.student_id)
      );
    }
    case "coach": {
      const coach = coaches.find((c) => c.coach_id === caller.id);
      return (
        coach !== undefined &&
        student.coach_id === coach.coach_id &&
        coach.student_ids.includes(student.student_id)
      );
    }
  }
}

/** Every student this caller may see, in file order. Built from `canAccessStudent`, never a second rule. */
export function visibleStudents(store: Store, caller: Caller): Student[] {
  return store.data.students.filter((s) => canAccessStudent(store, caller, s.student_id));
}

/**
 * Throws unless the caller may see this student.
 *  - no such student      -> not_found  (D1)
 *  - exists but not theirs -> forbidden (D1)
 * Messages never include any detail about the student.
 */
export function requireStudentAccess(store: Store, caller: Caller, studentId: string): Student {
  const student = store.data.students.find((s) => s.student_id === studentId);
  if (!student) {
    throw new ToolError("not_found", "No student was found with that student_id.");
  }
  if (!canAccessStudent(store, caller, studentId)) {
    throw new ToolError("forbidden", "You do not have access to that student.");
  }
  return student;
}

/**
 * Works out which student a call is about, then checks access (D12).
 * If `student_id` is missing:
 *  - a teen means themselves,
 *  - anyone with exactly one student means that student,
 *  - anyone with several students must say which one (needs_clarification).
 * The only names listed in that message are the caller's own students.
 */
export function resolveStudent(store: Store, caller: Caller, studentId: string | undefined): Student {
  if (studentId !== undefined) return requireStudentAccess(store, caller, studentId);

  if (caller.role === "teen") return requireStudentAccess(store, caller, caller.id);

  const mine = visibleStudents(store, caller);
  const [only] = mine;
  if (only !== undefined && mine.length === 1) return only;
  if (mine.length === 0) {
    throw new ToolError("not_found", "No students are linked to this account.");
  }
  const options = mine.map((s) => `${s.name} (${s.student_id})`).join(", ");
  throw new ToolError(
    "needs_clarification",
    `Which student do you mean? Ask the user, then call again with student_id. Options: ${options}.`,
  );
}

/** For coach-only features (such as internal FAQs). */
export function requireRole(caller: Caller, ...allowed: Role[]): void {
  if (!allowed.includes(caller.role)) {
    throw new ToolError("forbidden", "This is not available for your role.");
  }
}

/** Internal material (FAQ audience "internal") is for coaches only (D7). */
export function canSeeInternal(caller: Caller): boolean {
  return caller.role === "coach";
}
