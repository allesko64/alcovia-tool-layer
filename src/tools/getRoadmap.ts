import { resolveStudent } from "../access";
import { ToolError } from "../errors";
import { toRoadmapView } from "../views";
import { defineTool } from "./define";
import { describeTool } from "./describe";
import { getRoadmapResponse } from "./responseSchemas";
import { getRoadmapArgs } from "./schemas";

export const getRoadmap = defineTool({
  name: "get_roadmap",
  description: describeTool({
    does:
      "Returns a student's roadmap: their goals, each with milestones (title, status 'done', 'in_progress' or " +
      "'not_started', and due_date), plus updated_at, the date the roadmap was last updated.",
    useWhen:
      "the user asks what the goals are, what is left, what is done, or whether a particular milestone is finished.",
    doNotUseWhen:
      "you need session times (use list_sessions) or dated progress notes (use get_progress). The roadmap is shown " +
      "exactly as stored. If it seems to disagree with a progress note, tell the user both and do not decide which is right.",
    pass: "'student_id' of the student (see the schema for when it can be left out).",
    errors: {
      forbidden: "the caller may not see that student. Do not retry with another student_id.",
      not_found: "there is no such student_id, or the student has no roadmap yet. Say so; never invent a roadmap.",
      needs_clarification: "the caller has several students and no student_id was given. Ask the user which one, then call again.",
      invalid_request: "an argument is wrong or unknown. Fix it and call again.",
    },
  }),
  schema: getRoadmapArgs,
  response: getRoadmapResponse,
  handler: ({ store, caller }, args) => {
    // Access is checked first, so "no roadmap yet" is only ever said to someone allowed to know.
    const student = resolveStudent(store, caller, args.student_id);
    const roadmap = store.data.roadmaps.find((r) => r.student_id === student.student_id);
    if (!roadmap) {
      throw new ToolError(
        "not_found",
        "This student has no roadmap yet. Do not guess its contents; tell the user it has not been created.",
      );
    }
    // Returned exactly as stored (D8). Conflicts with progress logs are not resolved by guessing.
    return toRoadmapView(roadmap);
  },
});
