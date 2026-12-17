import path from "node:path";

const projectRoot = path.resolve(import.meta.dirname, "..");

/** Folder holding the dataset. `DATA_DIR` exists only so tests can point at modified copies. */
export function dataDir(): string {
  return process.env["DATA_DIR"] ?? path.join(projectRoot, "data");
}

/** Where successful actions are appended (one JSON object per line). */
export function actionLogPath(): string {
  return process.env["ACTIONS_LOG_PATH"] ?? path.join(projectRoot, "actions_log.jsonl");
}

export function port(): number {
  const raw = Number(process.env["PORT"]);
  return Number.isInteger(raw) && raw > 0 ? raw : 3000;
}
