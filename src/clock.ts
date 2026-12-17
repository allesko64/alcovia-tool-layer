import fs from "node:fs";
import path from "node:path";
import { z } from "zod";
import { dataDir } from "./config";
import { parseInstant } from "./time";

const metaSchema = z.object({ now: z.string() });

const cache = new Map<string, number>();

/**
 * The ONLY source of "now" in this service. It reads `meta.json`.
 * Nothing else in src/ may read the system clock (checked by a test).
 */
export function now(): Date {
  const file = path.join(dataDir(), "meta.json");
  let ms = cache.get(file);
  if (ms === undefined) {
    const meta = metaSchema.parse(JSON.parse(fs.readFileSync(file, "utf8")));
    const parsed = parseInstant(meta.now);
    if (parsed === null) throw new Error(`meta.json "now" is not a valid date-time: ${meta.now}`);
    ms = parsed;
    cache.set(file, ms);
  }
  return new Date(ms);
}
