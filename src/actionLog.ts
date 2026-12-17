import fs from "node:fs";
import { actionLogPath } from "./config";

/** Empties the action log (creates it if missing). Used by `POST /reset` and at server start. */
export function clearActionLog(): void {
  fs.writeFileSync(actionLogPath(), "");
}
