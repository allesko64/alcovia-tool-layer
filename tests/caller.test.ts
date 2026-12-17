import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/app";
import { asCoach, asParent, asTeen, callTool, expectError } from "./helpers";

let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  app = createApp();
  await request(app).post("/reset");
});

const post = (body: unknown) => request(app).post("/tools/list_students").send(body as object);

describe("2.3 who is calling", () => {
  it("2.3-a missing caller_id or role is invalid_request", async () => {
    expect((await post({ role: "parent", args: {} })).body.error.code).toBe("invalid_request");
    expect((await post({ caller_id: "P001", args: {} })).body.error.code).toBe("invalid_request");
    expect((await post({ args: {} })).body.error.code).toBe("invalid_request");
  });

  it("2.3-a caller_id or role of the wrong type, or empty, is invalid_request", async () => {
    for (const bad of [null, 5, ["P001"], { id: "P001" }, ""]) {
      expect((await post({ caller_id: bad, role: "parent", args: {} })).body.error.code).toBe("invalid_request");
      expect((await post({ caller_id: "P001", role: bad, args: {} })).body.error.code).toBe("invalid_request");
    }
  });

  it("2.3-b role 'admin' (or any unknown role) is invalid_request", async () => {
    for (const role of ["admin", "Parent", "TEEN", "superuser", "mentor"]) {
      expectError(await callTool(app, "list_students", { caller_id: "P001", role }), "invalid_request");
    }
  });

  it("2.3-c parent role with a student id is forbidden", async () => {
    const res = await callTool(app, "list_students", { caller_id: "ST001", role: "parent" });
    expectError(res, "forbidden");
    expect(res.status).toBe(403);
  });

  it("2.3-d a caller id that does not exist is forbidden", async () => {
    expectError(await callTool(app, "list_students", asParent("P999")), "forbidden");
    expectError(await callTool(app, "list_students", asTeen("ST999")), "forbidden");
    expectError(await callTool(app, "list_students", asCoach("C99")), "forbidden");
  });

  it("2.3-e teen role with a coach id is forbidden", async () => {
    expectError(await callTool(app, "list_students", { caller_id: "C01", role: "teen" }), "forbidden");
  });

  it("every mismatched id/role pair is forbidden", async () => {
    const ids = { teen: "ST001", parent: "P001", coach: "C01" } as const;
    for (const idRole of Object.keys(ids) as (keyof typeof ids)[]) {
      for (const role of Object.keys(ids) as (keyof typeof ids)[]) {
        const res = await callTool(app, "list_students", { caller_id: ids[idRole], role });
        if (idRole === role) expect(res.body.ok).toBe(true);
        else expectError(res, "forbidden");
      }
    }
  });

  it("the caller id is used exactly as sent: ' p001' and 'p001' are not P001", async () => {
    expectError(await callTool(app, "list_students", { caller_id: "p001", role: "parent" }), "forbidden");
    expectError(await callTool(app, "list_students", { caller_id: " P001", role: "parent" }), "forbidden");
  });

  it("a real caller of each role is accepted", async () => {
    for (const caller of [asTeen("ST001"), asParent("P001"), asCoach("C01")]) {
      expect((await callTool(app, "list_students", caller)).body.ok).toBe(true);
    }
  });

  it("a bad caller is refused before the arguments are looked at", async () => {
    const res = await callTool(app, "reschedule_session", asParent("P999"), { nonsense: true });
    expectError(res, "forbidden");
    expect(res.body.error?.message).not.toMatch(/session_id|new_datetime|nonsense/);
  });

  it("the message does not say whether the id exists or the role is wrong", async () => {
    const wrongRole = await callTool(app, "list_students", { caller_id: "ST001", role: "parent" });
    const noSuchId = await callTool(app, "list_students", asParent("P999"));
    expect(wrongRole.body.error?.message).toBe(noSuchId.body.error?.message);
  });
});
