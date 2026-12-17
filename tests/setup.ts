import os from "node:os";
import path from "node:path";

// Tests write to a throwaway action log so they never touch a real one.
process.env["ACTIONS_LOG_PATH"] = path.join(os.tmpdir(), `alcovia_actions_log_${process.pid}.jsonl`);
