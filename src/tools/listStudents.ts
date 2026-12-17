import { visibleStudents } from "../access";
import { toStudentView } from "../views";
import { defineTool } from "./define";
import { describeTool } from "./describe";
import { listStudentsResponse } from "./responseSchemas";
import { listStudentsArgs } from "./schemas";

/** Lower case with every space removed, so " AARAV " and "aa rav" compare fairly. */
const compact = (text: string): string => text.toLowerCase().replace(/\s+/g, "");

export const listStudents = defineTool({
  name: "list_students",
  description: describeTool({
    does:
      "Lists the students the caller is allowed to act for, optionally filtered by name. A teen sees only themselves, " +
      "a parent sees their children, a coach sees their assigned students. Each student has student_id, name, grade, " +
      "coach_id and status ('active' or 'paused').",
    useWhen:
      "you need a student_id; a parent or coach has several students and you must find the right one; the user names " +
      "a student (for example 'Aarav'); or you need to know whether a student is paused.",
    doNotUseWhen:
      "you want sessions, the roadmap or progress (use list_sessions, get_roadmap, get_progress). An empty list only " +
      "means nobody the caller can act for matches. Never say a student does not exist because of an empty list.",
    pass: "nothing is required. Optionally 'name' (part of a name; case and spaces are ignored).",
    errors: {
      invalid_request: "an argument is wrong, for example 'name' is not text or there is an unknown argument. Fix it and call again.",
      forbidden: "the caller's identity could not be verified. Do not retry.",
    },
  }),
  schema: listStudentsArgs,
  response: listStudentsResponse,
  handler: ({ store, caller }, args) => {
    // The filter runs on the students this caller may already see, so it can never reveal anyone else.
    const wanted = compact(args.name ?? "");
    const students = visibleStudents(store, caller).filter(
      (student) => wanted === "" || compact(student.name).includes(wanted),
    );
    return { students: students.map(toStudentView) };
  },
});
