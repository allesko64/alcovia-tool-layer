import { beforeAll, describe, expect, it } from "vitest";
import { blankToNull, cleanName, normalizeId } from "../src/data/clean";
import { loadDataset } from "../src/data/store";
import type { Dataset } from "../src/data/types";
import { dataDir } from "../src/config";
import { parseInstant, toIst } from "../src/time";

let data: Dataset;
beforeAll(() => {
  data = loadDataset(dataDir());
});

describe("1.2 cleaning the data", () => {
  it("1.2-a ST011 name becomes 'Aarav Khanna'", () => {
    expect(data.students.find((s) => s.student_id === "ST011")?.name).toBe("Aarav Khanna");
  });

  it("keeps names that are already correct, such as D'Souza", () => {
    expect(data.students.find((s) => s.student_id === "ST014")?.name).toBe("Kiara D'Souza");
    expect(data.parents.find((p) => p.parent_id === "P014")?.name).toBe("Joseph D'Souza");
  });

  it("1.2-b S057 appears exactly once", () => {
    expect(data.sessions.filter((s) => s.session_id === "S057")).toHaveLength(1);
    expect(data.sessions).toHaveLength(68);
  });

  it("1.2-c legacy DD/MM/YYYY dates become ISO", () => {
    const date = (id: string) => data.progressLogs.find((l) => l.log_id === id)?.date;
    expect(date("L006")).toBe("2026-12-17");
    expect(date("L023")).toBe("2026-12-07");
    expect(date("L042")).toBe("2026-11-09");
  });

  it("1.2-c every progress date is ISO", () => {
    for (const log of data.progressLogs) expect(log.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("1.2-d L010 belongs to ST003 (lowercase id fixed)", () => {
    expect(data.progressLogs.find((l) => l.log_id === "L010")?.student_id).toBe("ST003");
  });

  it("every student id in every file is upper case and trimmed", () => {
    const ids = [
      ...data.sessions.map((s) => s.student_id),
      ...data.progressLogs.map((l) => l.student_id),
      ...data.roadmaps.map((r) => r.student_id),
      ...data.students.map((s) => s.student_id),
      ...data.parents.flatMap((p) => p.student_ids),
      ...data.coaches.flatMap((c) => c.student_ids),
    ];
    for (const id of ids) expect(id).toMatch(/^ST\d{3}$/);
  });

  it("1.2-e S007 (UTC) is the same moment as 11:30 IST", () => {
    const s007 = data.sessions.find((s) => s.session_id === "S007");
    expect(s007?.start).toBe("2026-12-21T11:30:00+05:30");
    expect(parseInstant(s007!.start)).toBe(parseInstant("2026-12-21T06:00:00Z"));
  });

  it("every session start is expressed in IST", () => {
    for (const s of data.sessions) expect(s.start).toMatch(/\+05:30$/);
    expect(data.sessions.find((s) => s.session_id === "S008")?.start).toBe("2026-12-20T18:00:00+05:30");
  });

  it("1.2-f empty summary_for_family becomes null", () => {
    expect(data.sessions.find((s) => s.session_id === "S001")?.summary_for_family).toBeNull();
    expect(data.sessions.find((s) => s.session_id === "S011")?.summary_for_family).toBeNull();
    for (const s of data.sessions) {
      expect(s.summary_for_family).not.toBe("");
      expect(s.internal_note).not.toBe("");
    }
  });

  it("keeps real summaries unchanged", () => {
    expect(data.sessions.find((s) => s.session_id === "S006")?.summary_for_family).toBe(
      "Worked on talk structure.",
    );
  });

  it("does not drop or invent records", () => {
    expect(data.students).toHaveLength(15);
    expect(data.parents).toHaveLength(15);
    expect(data.coaches).toHaveLength(3);
    expect(data.progressLogs).toHaveLength(57);
    expect(data.faqs).toHaveLength(24);
    expect(data.roadmaps).toHaveLength(14); // ST015 has no roadmap yet
    expect(data.roadmaps.find((r) => r.student_id === "ST015")).toBeUndefined();
  });

  it("leaves conflicting source data as stored (D8: ST002 roadmap vs log L057)", () => {
    const log = data.progressLogs.find((l) => l.log_id === "L057");
    expect(log?.text).toContain("still pending");
    expect(data.roadmaps.find((r) => r.student_id === "ST002")).toBeDefined();
  });
});

describe("cleaning helpers", () => {
  it("normalizeId trims and upper-cases", () => {
    expect(normalizeId(" st003 ")).toBe("ST003");
  });

  it("cleanName only capitalises all-lowercase words", () => {
    expect(cleanName("  aarav   khanna ")).toBe("Aarav Khanna");
    expect(cleanName("Kiara D'Souza")).toBe("Kiara D'Souza");
    expect(cleanName("Mou McDonald")).toBe("Mou McDonald");
  });

  it("blankToNull handles nesting, arrays and whitespace", () => {
    expect(blankToNull({ a: "", b: "  ", c: ["", "x"], d: { e: "" }, f: 0, g: null })).toEqual({
      a: null,
      b: null,
      c: [null, "x"],
      d: { e: null },
      f: 0,
      g: null,
    });
  });

  it("toIst formats UTC instants in +05:30", () => {
    expect(toIst(Date.parse("2026-12-21T06:00:00Z"))).toBe("2026-12-21T11:30:00+05:30");
    expect(toIst(Date.parse("2026-12-31T20:00:00Z"))).toBe("2027-01-01T01:30:00+05:30");
  });
});
