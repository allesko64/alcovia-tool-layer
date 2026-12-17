import { describe, expect, it } from "vitest";
import { istMonth, normalizeDateOnly, parseDateOnly, parseInstant } from "../src/time";

describe("date parsing", () => {
  it("parseInstant requires a time zone", () => {
    expect(parseInstant("2026-12-28T17:30")).toBeNull();
    expect(parseInstant("2026-12-28T17:30:00")).toBeNull();
    expect(parseInstant("2026-12-28")).toBeNull();
  });

  it("parseInstant accepts Z and offsets and treats them as the same moment", () => {
    expect(parseInstant("2026-12-28T12:00:00Z")).toBe(parseInstant("2026-12-28T17:30:00+05:30"));
    expect(parseInstant("2026-12-28T17:30+05:30")).not.toBeNull();
  });

  it("parseInstant rejects junk and impossible dates", () => {
    for (const bad of ["not a date", "", "2026-02-30T10:00:00Z", "2026-13-01T10:00:00Z", "2026-12-28T25:00:00Z"]) {
      expect(parseInstant(bad)).toBeNull();
    }
  });

  it("parseDateOnly is strict", () => {
    expect(parseDateOnly("2026-12-17")).toBe("2026-12-17");
    for (const bad of ["17/12/2026", "yesterday", "2026-2-3", "2026-02-30", "2026-12-17T10:00:00Z", ""]) {
      expect(parseDateOnly(bad)).toBeNull();
    }
  });

  it("normalizeDateOnly accepts ISO and DD/MM/YYYY only", () => {
    expect(normalizeDateOnly("17/12/2026")).toBe("2026-12-17");
    expect(normalizeDateOnly("2026-12-17")).toBe("2026-12-17");
    expect(normalizeDateOnly("31/02/2026")).toBeNull();
    expect(normalizeDateOnly("12-17-2026")).toBeNull();
  });

  it("istMonth uses the IST calendar month, not UTC", () => {
    // 20:00 UTC on 30 Nov is already 1 Dec in IST.
    expect(istMonth(Date.parse("2026-11-30T20:00:00Z"))).toBe("2026-12");
  });
});
