import { z } from "zod";
import { tools } from "./tools/registry";

export interface ToolCatalogEntry {
  name: string;
  description: string;
  /** JSON Schema of the tool's `args`, generated from the same Zod schema the tool validates with. */
  input_schema: Record<string, unknown>;
}

/** What `GET /tools` returns: what a model reads to choose a tool and fill in its arguments. */
export function buildToolCatalog(): ToolCatalogEntry[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    input_schema: z.toJSONSchema(tool.schema, { io: "input" }),
  }));
}
