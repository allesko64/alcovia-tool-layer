import { z } from "zod";
import type { Store } from "./data/store";
import { ToolError } from "./errors";

export const ROLES = ["teen", "parent", "coach"] as const;
export type Role = (typeof ROLES)[number];

/** Who the assistant is acting for. Comes from the logged-in app, never from the model. */
export interface Caller {
  id: string;
  role: Role;
}

/** The outer shape of every tool request. */
export const requestEnvelopeSchema = z.object({
  caller_id: z.string().min(1),
  role: z.enum(ROLES),
  args: z.record(z.string(), z.unknown()),
});

/**
 * Confirms the caller is a real person with that role:
 * a teen is a student id, a parent is a parent id, a coach is a coach id.
 * The id is used exactly as sent (no tidying): it is the app's identity, not model text.
 * Anything else is `forbidden`, and the message says nothing about why.
 */
export function resolveCaller(store: Store, callerId: string, role: Role): Caller {
  const { students, parents, coaches } = store.data;
  const exists =
    role === "teen"
      ? students.some((s) => s.student_id === callerId)
      : role === "parent"
        ? parents.some((p) => p.parent_id === callerId)
        : coaches.some((c) => c.coach_id === callerId);

  if (!exists) {
    throw new ToolError("forbidden", "The caller could not be verified for this role.");
  }
  return { id: callerId, role };
}
