import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? sourceFiles(full) : full.endsWith(".ts") ? [full] : [];
  });
}

/** Code with comments removed, so a word in a comment is not mistaken for code. */
function withoutComments(code: string): string {
  return code.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`\\])\/\/.*$/gm, "$1");
}

describe("11.8 clean code", () => {
  it("11.8-a TypeScript is strict and `tsc --noEmit` passes", () => {
    const tsconfig = fs.readFileSync(path.join(root, "tsconfig.json"), "utf8");
    expect(tsconfig).toMatch(/"strict"\s*:\s*true/);
    const tscBin = path.join(root, "node_modules", "typescript", "bin", "tsc");
    expect(() => execFileSync(process.execPath, [tscBin, "--noEmit"], { cwd: root, stdio: "pipe" })).not.toThrow();
  }, 120_000);

  it("11.8-b no `any` type and no eval / new Function anywhere in src/", () => {
    const offenders: string[] = [];
    for (const file of sourceFiles(path.join(root, "src"))) {
      const code = withoutComments(fs.readFileSync(file, "utf8"));
      const found: [RegExp, string][] = [
        [/:\s*any\b/, ": any"],
        [/\bas\s+any\b/, "as any"],
        [/<any[,>]/, "<any>"],
        [/\bany\[\]/, "any[]"],
        [/@ts-ignore|@ts-nocheck/, "@ts-ignore"],
        [/\beval\s*\(/, "eval("],
        [/new\s+Function\s*\(/, "new Function("],
      ];
      for (const [pattern, label] of found) {
        if (pattern.test(code)) offenders.push(`${path.relative(root, file)}: ${label}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("11.8-d package.json lists only express and zod, plus the dev tools", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
    };
    expect(Object.keys(pkg.dependencies).sort()).toEqual(["express", "zod"]);
    expect(Object.keys(pkg.devDependencies).sort()).toEqual([
      "@types/express",
      "@types/node",
      "@types/supertest",
      "supertest",
      "tsx",
      "typescript",
      "vitest",
    ]);
  });

  it("the lockfile is committed alongside package.json", () => {
    expect(fs.existsSync(path.join(root, "package-lock.json"))).toBe(true);
  });
});
