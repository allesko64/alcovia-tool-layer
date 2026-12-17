import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { asParent, callTool, expectError } from "./helpers";

let app: ReturnType<typeof createApp>;
const caller = asParent("P014");
const validReschedule = { session_id: "S005", new_datetime: "2026-12-28T17:30:00+05:30" };

beforeEach(async () => {
  app = createApp();
  await request(app).post("/reset");
});

describe("2.2 argument checks", () => {
  it("2.2-a a missing required argument is invalid_request", async () => {
    expectError(await callTool(app, "search_faqs", caller, {}), "invalid_request");
    expectError(await callTool(app, "reschedule_session", caller, { session_id: "S005" }), "invalid_request");
    expectError(await callTool(app, "reschedule_session", caller, { new_datetime: validReschedule.new_datetime }), "invalid_request");
    expectError(await callTool(app, "escalate_to_coach", caller, { summary: "x" }), "invalid_request");
    expectError(await callTool(app, "escalate_to_coach", caller, { reason: "x" }), "invalid_request");
    expectError(await callTool(app, "log_feedback", caller, {}), "invalid_request");
  });

  it("2.2-b a wrong type (number, array, object, null, boolean) is invalid_request", async () => {
    for (const bad of [123, ["a"], { a: 1 }, null, true]) {
      expectError(await callTool(app, "search_faqs", caller, { query: bad }), "invalid_request");
      expectError(await callTool(app, "log_feedback", caller, { text: bad }), "invalid_request");
      expectError(await callTool(app, "list_students", caller, { name: bad }), "invalid_request");
      expectError(await callTool(app, "reschedule_session", caller, { ...validReschedule, session_id: bad }), "invalid_request");
    }
  });

  it("2.2-c an extra argument is invalid_request, on every tool", async () => {
    const tools: Record<string, Record<string, unknown>> = {
      list_students: {},
      get_roadmap: { student_id: "ST014" },
      list_sessions: { student_id: "ST014" },
      get_progress: { student_id: "ST014" },
      search_faqs: { query: "refund" },
      reschedule_session: validReschedule,
      escalate_to_coach: { student_id: "ST014", reason: "r", summary: "s" },
      log_feedback: { student_id: "ST014", text: "t" },
    };
    for (const [tool, args] of Object.entries(tools)) {
      const res = await callTool(app, tool, caller, { ...args, caller_id: "P001" });
      expectError(res, "invalid_request");
      expect(res.body.error?.message).toContain("caller_id");
    }
  });

  it("2.2-d `args` missing entirely is invalid_request", async () => {
    const res = await request(app).post("/tools/list_students").send({ caller_id: "P014", role: "parent" });
    expect(res.body.error.code).toBe("invalid_request");
  });

  it("2.2-d `args` that is not an object is invalid_request", async () => {
    for (const args of [null, "text", 5, [], [1]]) {
      const res = await request(app).post("/tools/list_students").send({ caller_id: "P014", role: "parent", args });
      expect(res.body.error.code).toBe("invalid_request");
    }
  });

  it("valid arguments pass validation", async () => {
    const res = await callTool(app, "reschedule_session", caller, validReschedule);
    expect(res.body.ok).toBe(true);
  });

  it("tidies ids: ' st003 ' is accepted as an id shape (access is covered in access.test.ts)", async () => {
    const res = await callTool(app, "get_roadmap", asParent("P003"), { student_id: " st003 " });
    expect(res.body.ok).toBe(true);
  });

  it("new_datetime needs a time zone and must be real", async () => {
    for (const bad of ["2026-12-28T17:30", "not a date", "2026-12-28", "2026-02-30T10:00:00Z", ""]) {
      expectError(await callTool(app, "reschedule_session", caller, { ...validReschedule, new_datetime: bad }), "invalid_request");
    }
    const utc = await callTool(app, "reschedule_session", caller, { ...validReschedule, new_datetime: "2026-12-28T12:00:00Z" });
    expect(utc.body.ok).toBe(true);
  });

  it("get_progress dates must be YYYY-MM-DD", async () => {
    for (const bad of ["17/12/2026", "yesterday", "2026-12-17T10:00:00Z", "2026-13-01"]) {
      expectError(await callTool(app, "get_progress", caller, { student_id: "ST014", from: bad }), "invalid_request");
      expectError(await callTool(app, "get_progress", caller, { student_id: "ST014", to: bad }), "invalid_request");
    }
  });

  it("list_sessions status must be upcoming or past", async () => {
    expectError(await callTool(app, "list_sessions", caller, { status: "later" }), "invalid_request");
    expect((await callTool(app, "list_sessions", caller, { status: "upcoming" })).body.ok).toBe(true);
  });

  it("text must not be empty or spaces only, and has a length limit (D14)", async () => {
    expectError(await callTool(app, "search_faqs", caller, { query: "   " }), "invalid_request");
    expectError(await callTool(app, "log_feedback", caller, { text: "" }), "invalid_request");
    expectError(await callTool(app, "log_feedback", caller, { text: "x".repeat(2001) }), "invalid_request");
    expect((await callTool(app, "log_feedback", caller, { text: "x".repeat(2000) })).body.ok).toBe(true);
    expectError(await callTool(app, "escalate_to_coach", caller, { reason: "x".repeat(101), summary: "s" }), "invalid_request");
    expectError(await callTool(app, "search_faqs", caller, { query: "x".repeat(201) }), "invalid_request");
  });

  it("error messages name the argument but never repeat the value sent", async () => {
    const secret = "SECRET-VALUE-12345";
    const res = await callTool(app, "reschedule_session", caller, { session_id: "S005", new_datetime: secret });
    expect(res.body.error?.message).toContain("new_datetime");
    expect(JSON.stringify(res.body)).not.toContain(secret);
    const extra = await callTool(app, "list_students", caller, { name: 5 });
    expect(extra.body.error?.message).toContain("name");
  });
});
