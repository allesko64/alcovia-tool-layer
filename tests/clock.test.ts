import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { now } from "../src/clock";
import { toIst } from "../src/time";

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : full.endsWith(".ts") ? [full] : [];
  });
}

describe("1.3 the clock", () => {
  it("1.3-a now() equals 2026-12-21T10:00:00+05:30", () => {
    expect(now().getTime()).toBe(Date.parse("2026-12-21T10:00:00+05:30"));
    expect(toIst(now().getTime())).toBe("2026-12-21T10:00:00+05:30");
  });

  it("now() does not move between calls (it is not the system clock)", async () => {
    const first = now().getTime();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(now().getTime()).toBe(first);
  });

  it("1.3-b nothing in src/ reads the system clock", () => {
    const srcDir = path.resolve(import.meta.dirname, "..", "src");
    const offenders: string[] = [];
    for (const file of sourceFiles(srcDir)) {
      const code = fs.readFileSync(file, "utf8");
      if (/Date\.now\s*\(/.test(code)) offenders.push(`${file}: Date.now()`);
      if (/new\s+Date\s*\(\s*\)/.test(code)) offenders.push(`${file}: new Date()`);
      if (/performance\.now\s*\(/.test(code)) offenders.push(`${file}: performance.now()`);
    }
    expect(offenders).toEqual([]);
  });
});
