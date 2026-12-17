import fs from "node:fs";
import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createAppContext } from "../src/app";
import { actionLogPath } from "../src/config";

describe("1.1 scaffold", () => {
  it("1.1-a server answers GET /tools with 200", async () => {
    const { app } = createAppContext();
    const res = await request(app).get("/tools");
    expect(res.status).toBe(200);
  });

  it("1.1-b unknown route returns a JSON error, not HTML", async () => {
    const { app } = createAppContext();
    const res = await request(app).get("/nope");
    expect(res.status).toBe(404);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body).toEqual({
      ok: false,
      error: { code: "not_found", message: expect.any(String) },
    });
  });

  it("does not advertise the framework (X-Powered-By)", async () => {
    const { app } = createAppContext();
    const res = await request(app).get("/tools");
    expect(res.headers["x-powered-by"]).toBeUndefined();
  });
});

describe("1.4 reset", () => {
  let ctx: ReturnType<typeof createAppContext>;

  beforeEach(() => {
    ctx = createAppContext();
  });

  it("1.4-a restores the original data after a change", async () => {
    // The reschedule tool arrives in Goal 5, so here we change the live data directly.
    const session = ctx.store.data.sessions.find((s) => s.session_id === "S001");
    expect(session?.start).toBe("2026-12-22T18:00:00+05:30");
    if (!session) throw new Error("S001 missing");
    session.start = "2026-12-30T10:00:00+05:30";
    ctx.store.data.students[0]!.name = "Changed";

    const res = await request(ctx.app).post("/reset");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, data: { reset: true } });

    const after = ctx.store.data.sessions.find((s) => s.session_id === "S001");
    expect(after?.start).toBe("2026-12-22T18:00:00+05:30");
    expect(ctx.store.data.students[0]?.name).toBe("Ishaan Verma");
  });

  it("1.4-a reset can be repeated and each reset gives fresh data", async () => {
    await request(ctx.app).post("/reset");
    ctx.store.data.sessions.length = 0;
    await request(ctx.app).post("/reset");
    expect(ctx.store.data.sessions.length).toBe(68);
  });

  it("1.4-b empties the action log", async () => {
    fs.writeFileSync(actionLogPath(), '{"tool":"x"}\n{"tool":"y"}\n');
    const res = await request(ctx.app).post("/reset");
    expect(res.status).toBe(200);
    expect(fs.readFileSync(actionLogPath(), "utf8")).toBe("");
  });

  it("1.4-b creates the log file if it does not exist", async () => {
    fs.rmSync(actionLogPath(), { force: true });
    await request(ctx.app).post("/reset");
    expect(fs.existsSync(actionLogPath())).toBe(true);
    expect(fs.readFileSync(actionLogPath(), "utf8")).toBe("");
  });
});
