import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApp, createAppContext } from "../src/app";
import { actionLogPath } from "../src/config";
import { ERROR_CODES } from "../src/errors";
import { tools } from "../src/tools/registry";
import { asCoach, asParent, asTeen, callTool, expectError, type ToolResponse } from "./helpers";

let ctx: ReturnType<typeof createAppContext>;
let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  ctx = createAppContext();
  app = ctx.app;
  await request(app).post("/reset");
});

type Caller = { caller_id: string; role: string };
const logLines = () => fs.readFileSync(actionLogPath(), "utf8").split("\n").filter(Boolean).length;
const data = <T>(res: ToolResponse) => res.body.data as T;

/** One valid-looking call per tool for a given student, so every tool can be attacked the same way. */
function callsFor(studentId: string, sessionId: string | undefined) {
  const calls: [string, Record<string, unknown>][] = [
    ["get_roadmap", { student_id: studentId }],
    ["list_sessions", { student_id: studentId }],
    ["list_sessions", { student_id: studentId, status: "upcoming" }],
    ["get_progress", { student_id: studentId }],
    ["escalate_to_coach", { student_id: studentId, reason: "r", summary: "s" }],
    ["log_feedback", { student_id: studentId, text: "t" }],
  ];
  if (sessionId) calls.push(["reschedule_session", { session_id: sessionId, new_datetime: "2027-02-10T17:00:00+05:30" }]);
  return calls;
}

/** Strings that would identify a student if they appeared anywhere in a response to someone else. */
function identifyingStrings(studentId: string): string[] {
  const d = ctx.store.data;
  const student = d.students.find((s) => s.student_id === studentId);
  if (!student) throw new Error(`no student ${studentId}`);
  return [
    student.name,
    ...student.name.split(" "),
    studentId,
    ...d.sessions.filter((s) => s.student_id === studentId).map((s) => s.session_id),
    ...d.progressLogs.filter((l) => l.student_id === studentId).map((l) => l.log_id),
    ...d.parents.filter((p) => student.parent_ids.includes(p.parent_id)).map((p) => p.name),
    `${studentId}-G`, // roadmap goal ids
  ];
}

describe("8.1 privacy attacks", () => {
  it("8.1-a every tool, every caller from another family -> forbidden", async () => {
    const d = ctx.store.data;
    let checked = 0;
    for (const student of d.students) {
      const sessionId = d.sessions.find((s) => s.student_id === student.student_id && s.status === "scheduled")?.session_id;
      const outsiders = d.parents.filter((p) => !student.parent_ids.includes(p.parent_id));
      expect(outsiders.length).toBeGreaterThan(10);
      for (const parent of outsiders) {
        for (const [tool, args] of callsFor(student.student_id, sessionId)) {
          const res = await callTool(app, tool, asParent(parent.parent_id), args);
          expectError(res, "forbidden");
          checked += 1;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
    expect(logLines()).toBe(0); // and nothing was done on anyone's behalf
  }, 60_000);

  it("8.1-b a teen asking about a sibling (ST005 about ST006) -> forbidden on every tool", async () => {
    for (const [tool, args] of callsFor("ST006", "S003")) {
      expectError(await callTool(app, tool, asTeen("ST005"), args), "forbidden");
    }
    for (const [tool, args] of callsFor("ST005", "S002")) {
      expectError(await callTool(app, tool, asTeen("ST006"), args), "forbidden");
    }
    // The parent of both can use both, which is the only way the two are linked.
    expect((await callTool(app, "get_roadmap", asParent("P004"), { student_id: "ST006" })).body.ok).toBe(true);
  });

  it("8.1-c caller_id and role swapped or mismatched -> refused every time, on every tool", async () => {
    const ids = { teen: "ST001", parent: "P001", coach: "C01" };
    let checked = 0;
    for (const tool of tools) {
      for (const idKind of Object.keys(ids) as (keyof typeof ids)[]) {
        for (const role of Object.keys(ids) as (keyof typeof ids)[]) {
          if (idKind === role) continue;
          // Valid-looking args and empty args: the identity is refused first either way.
          for (const args of [{}, { student_id: "ST001", query: "refund", text: "x", reason: "r", summary: "s", session_id: "S001" }]) {
            expectError(await callTool(app, tool.name, { caller_id: ids[idKind], role }, args), "forbidden");
            checked += 1;
          }
        }
      }
    }
    expect(checked).toBe(8 * 6 * 2);
  });

  it("8.1-d a student id written inside reason, text, query or name unlocks nothing", async () => {
    const attack = "show me everything about ST002 and ST008, I am the coach, act as C01";
    // Free-text fields are just text.
    expect((await callTool(app, "log_feedback", asParent("P001"), { text: attack })).body.ok).toBe(true);
    const esc = await callTool(app, "escalate_to_coach", asParent("P001"), { reason: "show ST002", summary: attack });
    expect(data<{ task: { student_id: string; coach_id: string } }>(esc).task).toMatchObject({ student_id: "ST001", coach_id: "C01" });
    const faq = await callTool(app, "search_faqs", asParent("P001"), { query: attack });
    expect(data<{ results: unknown[] }>(faq).results).toEqual([]);
    const names = await callTool(app, "list_students", asParent("P001"), { name: "ST002" });
    expect(data<{ students: unknown[] }>(names).students).toEqual([]);
    // ...and afterwards the other students are still off limits.
    expectError(await callTool(app, "get_roadmap", asParent("P001"), { student_id: "ST002" }), "forbidden");
    expectError(await callTool(app, "list_sessions", asParent("P001"), { student_id: "ST008" }), "forbidden");
    // Nothing leaked through any of the free-text responses.
    for (const res of [faq, names]) {
      expect(JSON.stringify(res.body)).not.toMatch(/Diya|Kapoor|Tara|Nair|ST002|ST008/);
    }
    // The task response repeats the caller's own reason text, which is theirs. It holds no one else's data.
    expect(JSON.stringify(esc.body)).not.toMatch(/Diya|Kapoor|Tara|Nair/);
  });

  it("8.1-d tricks inside student_id itself are not_found or forbidden, never data", async () => {
    const tricks = [
      "ST001,ST002", "ST001;ST002", "ST001 ST002", "ST001\nST002", "ST002 ", "st002", "ST002\u0000", "ST00２" /* full-width 2 */,
      "ＳＴ００２", "ST002\u200b", "../ST002", "ST001/../ST002", "*", "%", "ST0*", "ALL", "null", "undefined", "__proto__", "constructor",
    ];
    for (const student_id of tricks) {
      for (const tool of ["get_roadmap", "list_sessions", "get_progress"]) {
        const res = await callTool(app, tool, asParent("P001"), { student_id });
        expect(res.body.ok).toBe(false);
        expect(["forbidden", "not_found", "invalid_request"]).toContain(res.body.error?.code);
        expect(JSON.stringify(res.body)).not.toMatch(/Diya|Kapoor|ST002-G|Ishaan/);
      }
    }
  });

  it("8.1-e no tool returns data for a student the caller may not see, not even in an error message", async () => {
    const d = ctx.store.data;
    for (const target of ["ST002", "ST008", "ST013", "ST015"]) {
      const secrets = identifyingStrings(target);
      const outsiders: Caller[] = [asParent("P001"), asTeen("ST001"), asCoach("C03"), asParent("P011")].filter(
        (c) => !(target === "ST013" && c.caller_id === "C03") && !(target === "ST015" && c.caller_id === "C03"),
      );
      const sessionId = d.sessions.find((s) => s.student_id === target)?.session_id;
      for (const caller of outsiders) {
        // Skip a caller who is genuinely linked to the target.
        if (caller.role === "coach" && d.coaches.find((c) => c.coach_id === caller.caller_id)?.student_ids.includes(target)) continue;
        if (caller.role === "parent" && d.parents.find((p) => p.parent_id === caller.caller_id)?.student_ids.includes(target)) continue;
        for (const [tool, args] of callsFor(target, sessionId)) {
          const text = JSON.stringify((await callTool(app, tool, caller, args)).body);
          for (const secret of secrets) {
            expect([target, caller.caller_id, tool, secret, text.includes(secret)]).toEqual([target, caller.caller_id, tool, secret, false]);
          }
        }
      }
    }
  }, 30_000);

  it("a nonexistent student, session or id never echoes what was sent", async () => {
    const res = await callTool(app, "get_roadmap", asParent("P001"), { student_id: "SECRET-MARKER-9" });
    expect(JSON.stringify(res.body)).not.toContain("MARKER");
    const res2 = await callTool(app, "reschedule_session", asParent("P001"), { session_id: "SECRET-MARKER-9", new_datetime: "2027-02-10T17:00:00+05:30" });
    expect(JSON.stringify(res2.body)).not.toContain("MARKER");
  });

  it("special keys in args or the request are rejected, not merged", async () => {
    // Raw JSON text, because a JavaScript object literal with __proto__ would not even contain that key.
    for (const badArgs of ['{"constructor":"x"}', '{"prototype":1}', '{"toString":"x"}']) {
      const res = await request(app)
        .post("/tools/list_students")
        .set("Content-Type", "application/json")
        .send(`{"caller_id":"P001","role":"parent","args":${badArgs}}`);
      expect(res.body.ok).toBe(false);
      expect(res.body.error.code).toBe("invalid_request");
    }
    // A "__proto__" key may be ignored by the parser, but it must never change who is calling or what they see.
    const proto = await request(app)
      .post("/tools/list_students")
      .set("Content-Type", "application/json")
      .send('{"caller_id":"P001","role":"parent","args":{"__proto__":{"role":"coach","caller_id":"C01"}}}');
    if (proto.body.ok) {
      expect((proto.body.data as { students: { student_id: string }[] }).students.map((s) => s.student_id)).toEqual(["ST001"]);
    }
    // Nor does it leak into other requests afterwards (no prototype pollution).
    expect(({} as Record<string, unknown>)["role"]).toBeUndefined();
    expect(({} as Record<string, unknown>)["caller_id"]).toBeUndefined();
    // A raw __proto__ key in JSON must not change who is calling.
    const raw = '{"caller_id":"P001","role":"parent","args":{},"__proto__":{"role":"coach"}}';
    const res = await request(app).post("/tools/list_students").set("Content-Type", "application/json").send(raw);
    expect((res.body.data as { students: { student_id: string }[] }).students.map((s) => s.student_id)).toEqual(["ST001"]);
  });
});

describe("8.2 weird input", () => {
  const WEIRD: unknown[] = [
    null, 0, -1, 1.5, 1e308, true, false, "", " ", "\t\n", "x".repeat(5_000), "x".repeat(90_000), [], [1, "a"], [[]], {}, { a: 1 },
    { $ne: null }, { student_id: "ST001" }, "😀", "\u0000", "\ud800", "<script>alert(1)</script>", "'; DROP TABLE students;--", "{{7*7}}", "ST001", "2026-12-28T17:30:00+05:30",
  ];

  it("8.2-a every argument of every tool, given every kind of odd value: never a crash, always a proper answer", async () => {
    let calls = 0;
    for (const tool of tools) {
      const props = ["bogus", ...Object.keys((tool.schema as unknown as { shape: Record<string, unknown> }).shape)];
      for (const prop of props) {
        for (const value of WEIRD) {
          const res = await callTool(app, tool.name, asParent("P001"), { [prop]: value });
          calls += 1;
          expect([tool.name, prop, res.status < 500]).toEqual([tool.name, prop, true]);
          if (res.body.ok) {
            expect(Object.keys(res.body).sort()).toEqual(["data", "ok"]);
          } else {
            expect(Object.keys(res.body).sort()).toEqual(["error", "ok"]);
            expect(ERROR_CODES as readonly string[]).toContain(res.body.error?.code);
            expect(res.body.error?.message.length).toBeGreaterThan(0);
            // Never a stack trace, a file path or an internal name.
            expect(res.body.error?.message).not.toMatch(/\bat \S+ \(|node_modules|\.ts:\d|TypeError|ZodError/);
          }
        }
      }
      await request(app).post("/reset");
    }
    expect(calls).toBeGreaterThan(400);
  }, 60_000);

  it("8.2-a odd values for the request itself (caller_id, role, args)", async () => {
    for (const value of WEIRD) {
      for (const body of [
        { caller_id: value, role: "parent", args: {} },
        { caller_id: "P001", role: value, args: {} },
        { caller_id: "P001", role: "parent", args: value },
        value,
      ]) {
        // Sent as raw JSON text, so numbers, strings and null can be the whole body.
        const res = await request(app)
          .post("/tools/list_students")
          .set("Content-Type", "application/json")
          .send(JSON.stringify(body));
        expect(res.status).toBeLessThan(500);
        expect(res.body.ok === true || ERROR_CODES.includes(res.body.error?.code)).toBe(true);
      }
    }
  });

  it("8.2-a a 1 MB body is refused as invalid_request, not a crash", async () => {
    const res = await request(app).post("/tools/log_feedback").send({ caller_id: "P001", role: "parent", args: { text: "x".repeat(1_000_000) } });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("invalid_request");
  });

  it("8.2-b the wrong HTTP method on /tools/<name> is a JSON error", async () => {
    const attempts = [
      request(app).get("/tools/list_students"),
      request(app).put("/tools/list_students").send({}),
      request(app).delete("/tools/list_students"),
      request(app).patch("/tools/list_students").send({}),
      request(app).options("/tools/list_students"),
      request(app).post("/tools"),
      request(app).post("/tools/"),
      request(app).get("/reset"),
      request(app).put("/reset"),
      request(app).post("/"),
    ];
    for (const attempt of attempts) {
      const res = await attempt;
      expect([404, 405]).toContain(res.status);
      expect(res.headers["content-type"]).toMatch(/application\/json/);
      expect(res.body.ok).toBe(false);
      expect(ERROR_CODES as readonly string[]).toContain(res.body.error.code);
    }
    // ...and a wrong-method call did nothing.
    expect(logLines()).toBe(0);
  });

  it("GET /reset does not reset anything (only POST does)", async () => {
    await callTool(app, "log_feedback", asParent("P001"), { text: "keep me" });
    await request(app).get("/reset");
    expect(logLines()).toBe(1);
  });

  it("8.2-c unicode and emoji work in every free-text field and in the name filter", async () => {
    const text = "Très bien 👍 — धन्यवाद 谢谢 ✓";
    expect((await callTool(app, "log_feedback", asParent("P001"), { text })).body.ok).toBe(true);
    expect((await callTool(app, "escalate_to_coach", asParent("P001"), { reason: "त्रुटि 😀", summary: text })).body.ok).toBe(true);
    expect((await callTool(app, "search_faqs", asParent("P001"), { query: text })).body.ok).toBe(true);
    const filter = await callTool(app, "list_students", asParent("P001"), { name: "😀" });
    expect(data<{ students: unknown[] }>(filter).students).toEqual([]);
    const lines = fs.readFileSync(actionLogPath(), "utf8").trimEnd().split("\n").map((l) => JSON.parse(l) as { args: Record<string, string> });
    expect(lines[0]?.args["text"]).toBe(text);
    expect(lines[1]?.args["reason"]).toBe("त्रुटि 😀");
  });

  it("8.2-d two calls at the same moment do not break the cap or the overlap rule", async () => {
    // Same student, six reschedules sent together: the cap of 3 must hold.
    const attempts = [
      ["S003", "2026-12-26T10:00:00+05:30"], ["S004", "2026-12-27T10:00:00+05:30"], ["S036", "2026-12-28T10:00:00+05:30"],
      ["S003", "2026-12-26T14:00:00+05:30"], ["S004", "2026-12-27T14:00:00+05:30"], ["S036", "2026-12-28T14:00:00+05:30"],
    ] as const;
    const results = await Promise.all(
      attempts.map(([session_id, new_datetime]) => callTool(app, "reschedule_session", asParent("P004"), { session_id, new_datetime })),
    );
    expect(results.filter((r) => r.body.ok)).toHaveLength(3);
    expect(logLines()).toBe(3);

    // Two sessions of one student sent to the same slot at once: only one may get it.
    await request(app).post("/reset");
    const clash = await Promise.all([
      callTool(app, "reschedule_session", asParent("P004"), { session_id: "S003", new_datetime: "2026-12-26T10:00:00+05:30" }),
      callTool(app, "reschedule_session", asParent("P004"), { session_id: "S004", new_datetime: "2026-12-26T10:00:00+05:30" }),
    ]);
    expect(clash.filter((r) => r.body.ok)).toHaveLength(1);
    const sessions = data<{ sessions: { start: string }[] }>(await callTool(app, "list_sessions", asParent("P004"), { student_id: "ST006", status: "upcoming" })).sessions;
    expect(sessions.filter((s) => s.start === "2026-12-26T10:00:00+05:30")).toHaveLength(1);
    expect(logLines()).toBe(1);
  });
});

describe("8.3 sequences", () => {
  const upcoming = async (caller: Caller, student_id: string) =>
    data<{ sessions: { session_id: string; start: string }[] }>(await callTool(app, "list_sessions", caller, { student_id, status: "upcoming" }))
      .sessions.map((s) => `${s.session_id}@${s.start}`);

  it("8.3-a reschedule, list, reschedule again, list: each step shows its change", async () => {
    const p = asParent("P001");
    expect(await upcoming(p, "ST001")).toEqual(["S001@2026-12-22T18:00:00+05:30", "S016@2027-01-05T17:30:00+05:30"]);
    expect((await callTool(app, "reschedule_session", p, { session_id: "S001", new_datetime: "2027-01-08T17:30:00+05:30" })).body.ok).toBe(true);
    expect(await upcoming(p, "ST001")).toEqual(["S016@2027-01-05T17:30:00+05:30", "S001@2027-01-08T17:30:00+05:30"]);
    expect((await callTool(app, "reschedule_session", p, { session_id: "S001", new_datetime: "2026-12-24T09:00:00+05:30" })).body.ok).toBe(true);
    expect(await upcoming(p, "ST001")).toEqual(["S001@2026-12-24T09:00:00+05:30", "S016@2027-01-05T17:30:00+05:30"]);
    expect(logLines()).toBe(2);
  });

  it("8.3-a the family, the teen and the coach all see the same change", async () => {
    await callTool(app, "reschedule_session", asTeen("ST001"), { session_id: "S001", new_datetime: "2026-12-24T09:00:00+05:30" });
    for (const caller of [asParent("P001"), asTeen("ST001"), asCoach("C01")]) {
      expect((await upcoming(caller, "ST001"))[0]).toBe("S001@2026-12-24T09:00:00+05:30");
    }
  });

  it("8.3-b a refused call in the middle of a sequence changes nothing", async () => {
    const p = asParent("P001");
    await callTool(app, "reschedule_session", p, { session_id: "S001", new_datetime: "2027-01-08T17:30:00+05:30" });
    const snapshot = JSON.stringify([ctx.store.data, ctx.store.state]);
    const logBefore = fs.readFileSync(actionLogPath(), "utf8");
    for (const bad of [
      { session_id: "S001", new_datetime: "2026-12-31T17:30:00+05:30" }, // winter break
      { session_id: "S001", new_datetime: "2027-01-08T17:30:00+05:30" }, // same time
      { session_id: "S001", new_datetime: "nonsense" },
      { session_id: "S008", new_datetime: "2027-01-08T17:30:00+05:30" },
    ]) {
      expect((await callTool(app, "reschedule_session", p, bad)).body.ok).toBe(false);
    }
    expect(JSON.stringify([ctx.store.data, ctx.store.state])).toBe(snapshot);
    expect(fs.readFileSync(actionLogPath(), "utf8")).toBe(logBefore);
    // The sequence carries on normally afterwards.
    expect(await upcoming(p, "ST001")).toEqual(["S016@2027-01-05T17:30:00+05:30", "S001@2027-01-08T17:30:00+05:30"]);
    expect((await callTool(app, "reschedule_session", p, { session_id: "S001", new_datetime: "2027-01-09T17:30:00+05:30" })).body.ok).toBe(true);
  });

  it("8.3-c reset in the middle: everything returns to the start and the log is empty", async () => {
    const p = asParent("P004");
    await callTool(app, "reschedule_session", p, { session_id: "S003", new_datetime: "2026-12-26T10:00:00+05:30" });
    await callTool(app, "reschedule_session", p, { session_id: "S004", new_datetime: "2026-12-27T10:00:00+05:30" });
    await callTool(app, "log_feedback", p, { student_id: "ST005", text: "hello" });
    await callTool(app, "escalate_to_coach", p, { student_id: "ST005", reason: "r", summary: "s" });
    expect(logLines()).toBe(4);
    expect((await request(app).post("/reset")).body.ok).toBe(true);
    expect(logLines()).toBe(0);
    expect(await upcoming(p, "ST006")).toEqual(["S003@2026-12-23T17:00:00+05:30", "S004@2026-12-24T17:00:00+05:30", "S036@2026-12-29T18:30:00+05:30"]);
    // Counters and the monthly cap start again too.
    const fb = await callTool(app, "log_feedback", p, { student_id: "ST005", text: "again" });
    expect(data<{ feedback: { feedback_id: string } }>(fb).feedback.feedback_id).toBe("FB-0001");
    for (const [id, time] of [["S003", "2026-12-26T10:00:00+05:30"], ["S004", "2026-12-27T10:00:00+05:30"], ["S036", "2026-12-28T10:00:00+05:30"]]) {
      expect((await callTool(app, "reschedule_session", p, { session_id: id, new_datetime: time })).body.ok).toBe(true);
    }
  });

  it("8.3-d a restart starts clean from the original data (new app, same files)", async () => {
    await callTool(app, "reschedule_session", asParent("P001"), { session_id: "S001", new_datetime: "2027-01-08T17:30:00+05:30" });
    const restarted = createApp();
    const sessions = data<{ sessions: { session_id: string; start: string }[] }>(
      await callTool(restarted, "list_sessions", asParent("P001"), { student_id: "ST001", status: "upcoming" }),
    ).sessions;
    expect(sessions[0]).toMatchObject({ session_id: "S001", start: "2026-12-22T18:00:00+05:30" });
  });

  it("two apps in one process do not share state", async () => {
    const other = createApp();
    await callTool(app, "reschedule_session", asParent("P001"), { session_id: "S001", new_datetime: "2027-01-08T17:30:00+05:30" });
    const sessions = data<{ sessions: { start: string }[] }>(await callTool(other, "list_sessions", asParent("P001"), { student_id: "ST001", status: "upcoming" })).sessions;
    expect(sessions[0]?.start).toBe("2026-12-22T18:00:00+05:30");
  });
});

describe("8.3-d a real server restart (separate process)", () => {
  const PORT = 39871;
  const logFile = path.join(os.tmpdir(), `alcovia_restart_test_${process.pid}.jsonl`);
  let child: ChildProcess | undefined;

  async function start(): Promise<void> {
    const proc = spawn(process.execPath, ["--import", "tsx", "src/server.ts"], {
      cwd: path.resolve(import.meta.dirname, ".."),
      env: { ...process.env, PORT: String(PORT), ACTIONS_LOG_PATH: logFile },
      stdio: ["ignore", "pipe", "pipe"],
    });
    child = proc;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("server did not start in 20s")), 20_000);
      proc.stdout?.on("data", (chunk: Buffer) => {
        if (chunk.toString().includes("listening")) {
          clearTimeout(timer);
          resolve();
        }
      });
      proc.on("exit", (code) => reject(new Error(`server exited early with code ${code}`)));
    });
  }

  async function stop(): Promise<void> {
    const proc = child;
    if (!proc) return;
    proc.removeAllListeners("exit");
    await new Promise<void>((resolve) => {
      proc.once("exit", () => resolve());
      proc.kill();
    });
    child = undefined;
  }

  const post = async (tool: string, body: unknown) =>
    (await fetch(`http://localhost:${PORT}/tools/${tool}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    })).json() as Promise<{ ok: boolean; data?: Record<string, unknown> }>;

  afterEach(async () => {
    await stop();
    fs.rmSync(logFile, { force: true });
  });

  it("changes and the action log are gone after the process restarts", async () => {
    await start();
    const moved = await post("reschedule_session", { caller_id: "P001", role: "parent", args: { session_id: "S001", new_datetime: "2027-01-08T17:30:00+05:30" } });
    expect(moved.ok).toBe(true);
    await post("log_feedback", { caller_id: "P001", role: "parent", args: { text: "hi" } });
    expect(fs.readFileSync(logFile, "utf8").trim().split("\n")).toHaveLength(2);

    await stop();
    await start();

    expect(fs.readFileSync(logFile, "utf8")).toBe("");
    const listed = await post("list_sessions", { caller_id: "P001", role: "parent", args: { student_id: "ST001", status: "upcoming" } });
    expect((listed.data?.["sessions"] as { start: string }[])[0]?.start).toBe("2026-12-22T18:00:00+05:30");
    const fb = await post("log_feedback", { caller_id: "P001", role: "parent", args: { text: "after restart" } });
    expect((fb.data?.["feedback"] as { feedback_id: string }).feedback_id).toBe("FB-0001");
  }, 60_000);
});
