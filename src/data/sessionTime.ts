import { parseInstant } from "../time";
import type { Session } from "./types";

/** Start of a session as epoch milliseconds. Cleaned data always has a valid start, so a failure is a bug. */
export function startMs(session: Session): number {
  const ms = parseInstant(session.start);
  if (ms === null) throw new Error(`Session ${session.session_id} has an invalid start`);
  return ms;
}
