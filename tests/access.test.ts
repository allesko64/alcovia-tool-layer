import request from "supertest";
import { beforeEach, describe, expect, it } from "vitest";
import {
  canAccessStudent,
  canSeeInternal,
  requireRole,
  requireStudentAccess,
  resolveStudent,
  visibleStudents,
} from "../src/access";
import { createApp, createAppContext } from "../src/app";
import { ToolError } from "../src/errors";
import type { Caller } from "../src/identity";
import { asCoach, asParent, asTeen, callTool, expectError } from "./helpers";

let ctx: ReturnType<typeof createAppContext>;
let app: ReturnType<typeof createApp>;
beforeEach(async () => {
  ctx = createAppContext();
  app = ctx.app;
  await request(app).post("/reset");
});

const parent = (id: string): Caller => ({ id, role: "parent" });
const teen = (id: string): Caller => ({ id, role: "teen" });
const coach = (id: string): Caller => ({ id, role: "coach" });
const idsOf = (c: Caller) => visibleStudents(ctx.store, c).map((s) => s.student_id);

describe("3.1 who may see which student", () => {
  it("3.1-a P001 can see ST001, not ST002", () => {
    expect(canAccessStudent(ctx.store, parent("P001"), "ST001")).toBe(true);
    expect(canAccessStudent(ctx.store, parent("P001"), "ST002")).toBe(false);
    expect(idsOf(parent("P001"))).toEqual(["ST001"]);
  });

  it("3.1-b P004 can see both ST005 and ST006 (different coaches)", () => {
    expect(idsOf(parent("P004"))).toEqual(["ST005", "ST006"]);
  });

  it("3.1-c P006 and P007 can both see ST008", () => {
    expect(canAccessStudent(ctx.store, parent("P006"), "ST008")).toBe(true);
    expect(canAccessStudent(ctx.store, parent("P007"), "ST008")).toBe(true);
  });

  it("3.1-d teen ST001 cannot see ST002, and sees only themselves", () => {
    expect(canAccessStudent(ctx.store, teen("ST001"), "ST002")).toBe(false);
    expect(idsOf(teen("ST001"))).toEqual(["ST001"]);
  });

  it("3.1-e C01 sees ST001, ST002, ST005, ST008, ST012 and not ST003", () => {
    expect(idsOf(coach("C01"))).toEqual(["ST001", "ST002", "ST005", "ST008", "ST012"]);
    expect(canAccessStudent(ctx.store, coach("C01"), "ST003")).toBe(false);
  });

  it("a sibling cannot see a sibling (ST005 vs ST006)", () => {
    expect(canAccessStudent(ctx.store, teen("ST005"), "ST006")).toBe(false);
  });

  it("a parent id is not a student id, and the reverse", () => {
    expect(canAccessStudent(ctx.store, { id: "P001", role: "teen" }, "ST001")).toBe(false);
    expect(canAccessStudent(ctx.store, { id: "ST001", role: "parent" }, "ST001")).toBe(false);
    expect(canAccessStudent(ctx.store, { id: "ST001", role: "coach" }, "ST001")).toBe(false);
  });

  it("a student that does not exist is never accessible", () => {
    for (const c of [teen("ST001"), parent("P001"), coach("C01")]) {
      expect(canAccessStudent(ctx.store, c, "ST999")).toBe(false);
    }
  });

  it("FAIL CLOSED: if parents.json and students.json disagree, access is denied", () => {
    // students.json says P001 is the parent of ST001; remove the link from parents.json only.
    const p001 = ctx.store.data.parents.find((p) => p.parent_id === "P001");
    if (!p001) throw new Error("P001 missing");
    p001.student_ids = [];
    expect(canAccessStudent(ctx.store, parent("P001"), "ST001")).toBe(false);
  });

  it("FAIL CLOSED: a parent who lists a child that does not list them gets nothing", () => {
    // parents.json says P001 also has ST002, but students.json says ST002's parent is P002.
    const p001 = ctx.store.data.parents.find((p) => p.parent_id === "P001");
    p001?.student_ids.push("ST002");
    expect(canAccessStudent(ctx.store, parent("P001"), "ST002")).toBe(false);
  });

  it("FAIL CLOSED: if coaches.json and students.json disagree, access is denied", () => {
    const c01 = ctx.store.data.coaches.find((c) => c.coach_id === "C01");
    if (!c01) throw new Error("C01 missing");
    c01.student_ids = c01.student_ids.filter((id) => id !== "ST001");
    expect(canAccessStudent(ctx.store, coach("C01"), "ST001")).toBe(false);
    // And the other way round: a coach who lists a student assigned to someone else.
    const c02 = ctx.store.data.coaches.find((c) => c.coach_id === "C02");
    c02?.student_ids.push("ST001");
    expect(canAccessStudent(ctx.store, coach("C02"), "ST001")).toBe(false);
  });

  it("3.1-f a parent asking for a coach-only thing is refused", () => {
    expect(() => requireRole(parent("P001"), "coach")).toThrow(ToolError);
    expect(() => requireRole(teen("ST001"), "coach")).toThrow(ToolError);
    expect(() => requireRole(coach("C01"), "coach")).not.toThrow();
    expect(canSeeInternal(parent("P001"))).toBe(false);
    expect(canSeeInternal(teen("ST001"))).toBe(false);
    expect(canSeeInternal(coach("C01"))).toBe(true);
  });
});

describe("access errors (D1) and safe messages", () => {
  it("does not exist -> not_found; exists but not yours -> forbidden", () => {
    const code = (fn: () => unknown) => {
      try {
        fn();
      } catch (e) {
        return e instanceof ToolError ? e.code : "other";
      }
      return "none";
    };
    expect(code(() => requireStudentAccess(ctx.store, parent("P001"), "ST999"))).toBe("not_found");
    expect(code(() => requireStudentAccess(ctx.store, parent("P001"), "ST008"))).toBe("forbidden");
    expect(code(() => requireStudentAccess(ctx.store, parent("P001"), "ST001"))).toBe("none");
  });

  it("a refusal says nothing about the student", async () => {
    const res = await callTool(app, "get_roadmap", asParent("P001"), { student_id: "ST008" });
    expectError(res, "forbidden");
    const text = JSON.stringify(res.body);
    for (const leak of ["Tara", "Nair", "ST008", "Farah", "C01"]) expect(text).not.toContain(leak);
  });
});

describe("3.3 id tidying", () => {
  it("3.3-a P003 asking for ' st003 ' works like ST003", async () => {
    const tidy = await callTool(app, "get_roadmap", asParent("P003"), { student_id: " st003 " });
    const plain = await callTool(app, "get_roadmap", asParent("P003"), { student_id: "ST003" });
    expect(tidy.body.ok).toBe(true);
    expect(tidy.body).toEqual(plain.body);
  });

  it("3.3-b P001 asking for ' st003 ' is still forbidden", async () => {
    expectError(await callTool(app, "get_roadmap", asParent("P001"), { student_id: " st003 " }), "forbidden");
    expectError(await callTool(app, "list_sessions", asParent("P001"), { student_id: "st003" }), "forbidden");
    expectError(await callTool(app, "get_progress", asParent("P001"), { student_id: "\tST003\n" }), "forbidden");
  });

  it("tidying cannot be used to sneak past access on the action tools", async () => {
    expectError(await callTool(app, "log_feedback", asTeen("ST010"), { student_id: " st011 ", text: "hi" }), "forbidden");
    expectError(
      await callTool(app, "escalate_to_coach", asParent("P001"), { student_id: "st009", reason: "r", summary: "s" }),
      "forbidden",
    );
  });
});

describe("D1: not_found versus forbidden over HTTP", () => {
  it("an unknown student id is not_found, another family's student is forbidden", async () => {
    expectError(await callTool(app, "get_roadmap", asParent("P001"), { student_id: "ST999" }), "not_found");
    expectError(await callTool(app, "get_roadmap", asParent("P001"), { student_id: "ST002" }), "forbidden");
  });

  it("every student tool applies the rule", async () => {
    const calls: [string, Record<string, unknown>][] = [
      ["get_roadmap", {}],
      ["list_sessions", {}],
      ["get_progress", {}],
      ["escalate_to_coach", { reason: "r", summary: "s" }],
      ["log_feedback", { text: "t" }],
    ];
    for (const [tool, extra] of calls) {
      expectError(await callTool(app, tool, asParent("P001"), { student_id: "ST002", ...extra }), "forbidden");
      expect((await callTool(app, tool, asParent("P001"), { student_id: "ST001", ...extra })).body.ok).toBe(true);
    }
  });
});

describe("D12: missing student_id", () => {
  it("a teen means themselves", () => {
    expect(resolveStudent(ctx.store, teen("ST004"), undefined).student_id).toBe("ST004");
  });

  it("a parent with one child means that child", async () => {
    expect(resolveStudent(ctx.store, parent("P009"), undefined).student_id).toBe("ST009");
    expect((await callTool(app, "get_roadmap", asParent("P009"), {})).body.ok).toBe(true);
  });

  it("a parent with several children gets needs_clarification, listing only their own children", async () => {
    const res = await callTool(app, "get_roadmap", asParent("P004"), {});
    expectError(res, "needs_clarification");
    const message = res.body.error?.message ?? "";
    expect(message).toContain("ST005");
    expect(message).toContain("ST006");
    expect(message).toContain("Kabir Sethi");
    expect(message).not.toMatch(/ST001|ST008|Tara/);
  });

  it("a coach with several students gets needs_clarification", async () => {
    expectError(await callTool(app, "list_sessions", asCoach("C01"), {}), "needs_clarification");
  });

  it("a teen can omit student_id on every student tool", async () => {
    const calls: [string, Record<string, unknown>][] = [
      ["get_roadmap", {}],
      ["list_sessions", {}],
      ["get_progress", {}],
      ["escalate_to_coach", { reason: "r", summary: "s" }],
      ["log_feedback", { text: "t" }],
    ];
    for (const [tool, args] of calls) {
      expect((await callTool(app, tool, asTeen("ST001"), args)).body.ok).toBe(true);
    }
  });
});
