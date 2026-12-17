import fs from "node:fs";
import { now } from "./clock";
import { actionLogPath } from "./config";
import type { Caller } from "./identity";
import { toIst } from "./time";

/** Empties the action log (creates it if missing). Used by `POST /reset` and at server start. */
export function clearActionLog(): void {
  fs.writeFileSync(actionLogPath(), "");
}

/** One line of actions_log.jsonl. These four keys, and nothing else (11.7-c). */
export interface ActionLogEntry {
  time: string;
  tool: string;
  caller: Caller;
  /** What was actually applied (resolved ids, ids made, old and new values), not just what was sent. */
  args: Record<string, unknown>;
}

/**
 * Appends one JSON line. It is written in a single synchronous call, BEFORE the change is applied.
 * If the write fails this throws, the caller's change never happens, and the user gets a safe generic error.
 */
export function appendAction(tool: string, caller: Caller, args: Record<string, unknown>): void {
  const entry: ActionLogEntry = {
    time: toIst(now().getTime()),
    tool,
    caller: { id: caller.id, role: caller.role },
    args,
  };
  fs.appendFileSync(actionLogPath(), `${JSON.stringify(entry)}\n`);
}
