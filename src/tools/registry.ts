import type { Tool } from "./define";
import { escalateToCoach } from "./escalateToCoach";
import { getProgress } from "./getProgress";
import { getRoadmap } from "./getRoadmap";
import { listSessions } from "./listSessions";
import { listStudents } from "./listStudents";
import { logFeedback } from "./logFeedback";
import { rescheduleSession } from "./rescheduleSession";
import { searchFaqs } from "./searchFaqs";

export const tools: readonly Tool[] = [
  listStudents,
  getRoadmap,
  listSessions,
  getProgress,
  searchFaqs,
  rescheduleSession,
  escalateToCoach,
  logFeedback,
];

// A Map, not an object: a tool name like "constructor" must not find anything.
const byName = new Map(tools.map((tool) => [tool.name, tool]));

export function findTool(name: string): Tool | undefined {
  return byName.get(name);
}
