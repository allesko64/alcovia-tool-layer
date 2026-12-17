import fs from "node:fs";
import path from "node:path";
import { cleanDataset } from "./clean";
import type { Dataset } from "./types";

function readJson(dir: string, file: string): unknown {
  return JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
}

/** Reads and cleans every dataset file. Throws if anything is malformed. */
export function loadDataset(dir: string): Dataset {
  return cleanDataset({
    students: readJson(dir, "students.json"),
    parents: readJson(dir, "parents.json"),
    coaches: readJson(dir, "coaches.json"),
    roadmaps: readJson(dir, "roadmaps.json"),
    sessions: readJson(dir, "sessions.json"),
    progressLogs: readJson(dir, "progress_logs.json"),
    faqs: readJson(dir, "faqs.json"),
  });
}

/** One reschedule this service has carried out. Used for the monthly cap (F017, D9). */
export interface RescheduleRecord {
  student_id: string;
  /** When it happened, from now() (epoch ms). */
  at_ms: number;
}

/** Things that change while the service runs, apart from the dataset itself. */
export interface RuntimeState {
  tasksCreated: number;
  feedbackCreated: number;
  reschedules: RescheduleRecord[];
}

const freshState = (): RuntimeState => ({ tasksCreated: 0, feedbackCreated: 0, reschedules: [] });

/**
 * Holds the live data (changed by actions) and an untouched cleaned copy used by reset.
 * Created once at startup; files are read only here.
 */
export class Store {
  /** The live data. Tools read it; action tools change it. */
  data: Dataset;
  /** Counters and the reschedule history. Cleared by reset together with the data. */
  state: RuntimeState = freshState();
  private readonly pristine: Dataset;

  constructor(dir: string) {
    this.pristine = loadDataset(dir);
    this.data = structuredClone(this.pristine);
  }

  /** Throws away every change and goes back to the cleaned original data. */
  reset(): void {
    this.data = structuredClone(this.pristine);
    this.state = freshState();
  }
}
