import { resolveStudent } from "../access";
import { ToolError } from "../errors";
import { toRoadmapView } from "../views";
import { defineTool } from "./define";
import { getRoadmapArgs } from "./schemas";

export const getRoadmap = defineTool({
  name: "get_roadmap",
  schema: getRoadmapArgs,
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
