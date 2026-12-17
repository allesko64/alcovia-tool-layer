import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { dataDir } from "../src/config";

/**
 * Goal 7: replay the 8 calls from data/sample_calls.json against the real HTTP app
 * and compare the whole response with the expected one.
 */
interface SampleCall {
  tool: string;
  request: unknown;
  response: Record<string, unknown>;
  note?: string;
}
const samples: SampleCall[] = JSON.parse(fs.readFileSync(path.join(dataDir(), "sample_calls.json"), "utf8"));

let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  app = createApp();
  await request(app).post("/reset");
});

type Json = Record<string, unknown>;

/**
 * `task_id` and `feedback_id` can be any unique non-empty string (the sample notes say so):
 * check that, then blank them so the rest of the response can be compared exactly.
 */
function normalise(body: Json): Json {
  const copy = structuredClone(body) as { data?: { task?: Json; feedback?: Json } };
  for (const holder of [copy.data?.task, copy.data?.feedback]) {
    if (!holder) continue;
    for (const key of ["task_id", "feedback_id"]) {
      if (key in holder) {
        expect(typeof holder[key]).toBe("string");
        expect((holder[key] as string).length).toBeGreaterThan(0);
        holder[key] = "<id>";
      }
    }
  }
  return copy as Json;
}

async function replay(sample: SampleCall) {
  const res = await request(app).post(`/tools/${sample.tool}`).send(sample.request as object);
  return { status: res.status, body: res.body as Json };
}

/**
 * The FAQ sample note says: the right entry must come first, and other relevant entries after it are fine.
 * So for that one tool the results list is checked by its first entry; everything else is compared exactly.
 */
function matches(sample: SampleCall, actual: Json): void {
  if (sample.tool === "search_faqs") {
    const expected = sample.response as { ok: boolean; data: { results: unknown[] } };
    const got = actual as { ok: boolean; data: { results: unknown[] } };
    expect(got.ok).toBe(expected.ok);
    expect(Object.keys(got).sort()).toEqual(Object.keys(expected).sort());
    expect(got.data.results[0]).toStrictEqual(expected.data.results[0]);
    return;
  }
  expect(normalise(actual)).toStrictEqual(normalise(sample.response));
}

describe("7.1 every sample call passes", () => {
  it("the file has the 8 sample calls, one per tool", () => {
    expect(samples.map((s) => s.tool).sort()).toEqual([
      "escalate_to_coach", "get_progress", "get_roadmap", "list_sessions",
      "list_students", "log_feedback", "reschedule_session", "search_faqs",
    ]);
  });

  it("7.1-a all 8 sample responses match", async () => {
    for (const sample of samples) {
      const { status, body } = await replay(sample);
      expect([sample.tool, status]).toEqual([sample.tool, 200]);
      matches(sample, body);
    }
  });

  for (const sample of [
    "list_students", "get_roadmap", "list_sessions", "get_progress",
    "search_faqs", "reschedule_session", "escalate_to_coach", "log_feedback",
  ]) {
    it(`7.1-a ${sample}: matches when it is the first and only call after a reset`, async () => {
      const found = samples.find((s) => s.tool === sample);
      if (!found) throw new Error(`no sample for ${sample}`);
      const { status, body } = await replay(found);
      expect(status).toBe(200);
      matches(found, body);
    });
  }

  it("7.1-a the order of the calls does not matter (replayed backwards)", async () => {
    for (const sample of [...samples].reverse()) {
      matches(sample, (await replay(sample)).body);
    }
  });

  it("7.1-b run them twice with a reset in between: same result", async () => {
    const first: Json[] = [];
    for (const sample of samples) first.push((await replay(sample)).body);

    expect((await request(app).post("/reset")).body.ok).toBe(true);

    const second: Json[] = [];
    for (const sample of samples) second.push((await replay(sample)).body);

    expect(second.map(normalise)).toStrictEqual(first.map(normalise));
    // Ids start again after a reset, so even the "any unique string" ids come out the same.
    expect(second).toStrictEqual(first);
  });

  it("without a reset, repeating the reschedule gives a different (correct) answer, not a crash", async () => {
    const reschedule = samples.find((s) => s.tool === "reschedule_session");
    if (!reschedule) throw new Error("no reschedule sample");
    expect((await replay(reschedule)).body["ok"]).toBe(true);
    const again = await replay(reschedule); // the session is already at that time
    expect(again.body["ok"]).toBe(false);
    expect((again.body["error"] as { code: string }).code).toBe("invalid_request");
  });
});
