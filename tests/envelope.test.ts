import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createApp, createAppContext } from "../src/app";
import { ERROR_CODES } from "../src/errors";
import { asParent, callTool, expectError } from "./helpers";

let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  app = createApp();
  await request(app).post("/reset");
});

describe("2.1 envelope and error codes", () => {
  it("2.1-a every success response has exactly `ok` and `data`", async () => {
    const res = await callTool(app, "list_students", asParent("P001"));
    expect(res.status).toBe(200);
    expect(Object.keys(res.body).sort()).toEqual(["data", "ok"]);
    expect(res.body.ok).toBe(true);
  });

  it("2.1-b every failure has exactly `ok` and `error`, a code from the allowed four, and a message", async () => {
    const failures = [
      await callTool(app, "no_such_tool", asParent("P001")),
      await callTool(app, "list_students", { caller_id: "P999", role: "parent" }),
      await callTool(app, "list_students", asParent("P001"), { bogus: 1 }),
      await callTool(app, "list_students", { caller_id: "P001", role: "admin" }),
      { status: 400, body: (await request(app).post("/tools/list_students").send("{bad")).body },
    ];
    for (const res of failures) {
      expect(Object.keys(res.body).sort()).toEqual(["error", "ok"]);
      expect(res.body.ok).toBe(false);
      expect(ERROR_CODES as readonly string[]).toContain(res.body.error?.code);
      expect(res.body.error?.message.trim().length).toBeGreaterThan(0);
    }
  });

  it("2.1-c malformed JSON returns invalid_request, not a crash", async () => {
    const res = await request(app)
      .post("/tools/list_students")
      .set("Content-Type", "application/json")
      .send('{"caller_id": "P001", "role": ');
    expect(res.status).toBe(400);
    expect(res.headers["content-type"]).toMatch(/application\/json/);
    expect(res.body.ok).toBe(false);
    expect(res.body.error.code).toBe("invalid_request");
  });

  it("2.1-c a body that is not JSON at all is invalid_request", async () => {
    const res = await request(app).post("/tools/list_students").set("Content-Type", "text/plain").send("hello");
    expect(res.body.error.code).toBe("invalid_request");
  });

  it("2.1-c an empty body and a JSON array body are invalid_request", async () => {
    const empty = await request(app).post("/tools/list_students");
    expect(empty.body.error.code).toBe("invalid_request");
    const array = await request(app).post("/tools/list_students").send([1, 2]);
    expect(array.body.error.code).toBe("invalid_request");
  });

  it("2.1-d unknown tool name returns not_found", async () => {
    const res = await callTool(app, "delete_everything", asParent("P001"));
    expectError(res, "not_found");
    expect(res.status).toBe(404);
  });

  it("2.1-d names that exist on every object (constructor, __proto__) are not tools", async () => {
    for (const name of ["constructor", "__proto__", "toString"]) {
      expectError(await callTool(app, name, asParent("P001")), "not_found");
    }
  });

  it("HTTP status matches the code", async () => {
    expect((await callTool(app, "list_students", asParent("P001"), { x: 1 })).status).toBe(400);
    expect((await callTool(app, "list_students", asParent("P999"))).status).toBe(403);
  });

  it("an unexpected crash gives a generic answer with no details", async () => {
    // Tools are not built yet, so force a crash from outside: break the store so the caller lookup throws.
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const ctx = createAppContext();
    (ctx.store.data as unknown as { students: unknown }).students = null;
    const res = await callTool(ctx.app, "list_students", { caller_id: "ST001", role: "teen" });
    expect(logged).toHaveBeenCalled(); // details go to the server log only
    logged.mockRestore();
    expect(res.status).toBe(500);
    expect(res.body.error?.code).toBe("invalid_request");
    expect(res.body.error?.message).toContain("Nothing was changed");
    expect(JSON.stringify(res.body)).not.toMatch(/TypeError|null|at \w|\.ts|node_modules/);
  });
});
