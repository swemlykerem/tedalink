import { describe, expect, it } from "vitest";
import { addDays, addWorkingDays, compareDates, daysBetween, mondayOf, weekday } from "./dates";

describe("dates", () => {
  it("adds days across month and year ends", () => {
    expect(addDays("2026-12-30", 3)).toBe("2027-01-02");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("counts days between dates", () => {
    expect(daysBetween("2026-12-20", "2026-12-23")).toBe(3);
    expect(daysBetween("2026-12-23", "2026-12-20")).toBe(-3);
  });

  it("knows weekdays and Mondays", () => {
    expect(weekday("2026-12-21")).toBe(0); // Monday
    expect(weekday("2026-12-20")).toBe(6); // Sunday
    expect(mondayOf("2026-12-20")).toBe("2026-12-14");
    expect(mondayOf("2026-12-21")).toBe("2026-12-21");
  });

  it("skips weekends when adding working days", () => {
    expect(addWorkingDays("2026-12-18", 1)).toBe("2026-12-21"); // Friday → Monday
    expect(addWorkingDays("2026-12-21", 5)).toBe("2026-12-28");
  });

  it("orders dates", () => {
    expect(compareDates("2026-01-02", "2026-01-01")).toBeGreaterThan(0);
  });

  it("rejects malformed dates", () => {
    expect(() => addDays("20-12-2026", 1)).toThrow();
  });
});
