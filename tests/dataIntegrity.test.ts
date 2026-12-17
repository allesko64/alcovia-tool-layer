import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** The dataset must stay exactly as supplied. All cleaning happens in code. */
const ORIGINAL_SHA256: Record<string, string> = {
  "coaches.json": "914db14e6f5c9a0007fe8d8d3a9bcbf0968822794564df96d195bcbb4259af22",
  "faqs.json": "83b3142eaa3df6d6f42d6ccdd5c4c4823aa33fc27ba498520d376083558f2616",
  "meta.json": "144c3951ad009efb0ad19ab9bbc9db056652b80977910807afce2fea0d07c28d",
  "parents.json": "7c06576f38d1ff8145c4f805b6faa562d57ddd65d6c9338986bd16ab8b9dbb5d",
  "progress_logs.json": "ca03607e5df902e27bafa9edfc2a4fcb69b3a40200d02eb8c93cb4726300c7ef",
  "roadmaps.json": "f4c5cebd09d409a08201d22f9f0f534a8e09c0cd999018f6c812f73f02bb4a9e",
  "sample_calls.json": "bce4e2e685c04b62df3113d7c694b41aeaf457208071c011ab7007e0de3b85c3",
  "sessions.json": "0f08b53356694dae1c60b66e7d0fe7d6b4a48c070fbc1b3a23450f7c018607ee",
  "students.json": "4c7de3d196011ef06f2cf54ccabfb4e9300e03fb0367bebe4294538930b35dcb",
};

describe("data/ is untouched", () => {
  it("every file matches its original checksum", () => {
    const dir = path.resolve(import.meta.dirname, "..", "data");
    const actual: Record<string, string> = {};
    for (const file of Object.keys(ORIGINAL_SHA256)) {
      // Ignore line-ending differences from git on Windows.
      const text = fs.readFileSync(path.join(dir, file), "utf8").replace(/\r\n/g, "\n");
      actual[file] = crypto.createHash("sha256").update(text).digest("hex");
    }
    expect(actual).toEqual(ORIGINAL_SHA256);
  });
});
