import { visibleStudents } from "../access";
import { toStudentView } from "../views";
import { defineTool } from "./define";
import { listStudentsArgs } from "./schemas";

/** Lower case with every space removed, so " AARAV " and "aa rav" compare fairly. */
const compact = (text: string): string => text.toLowerCase().replace(/\s+/g, "");

export const listStudents = defineTool({
  name: "list_students",
  schema: listStudentsArgs,
  handler: ({ store, caller }, args) => {
    // The filter runs on the students this caller may already see, so it can never reveal anyone else.
    const wanted = compact(args.name ?? "");
    const students = visibleStudents(store, caller).filter(
      (student) => wanted === "" || compact(student.name).includes(wanted),
    );
    return { students: students.map(toStudentView) };
  },
});
