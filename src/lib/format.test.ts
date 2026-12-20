import { describe, expect, it } from "vitest";
import {
  formatDate,
  formatDayRange,
  formatDays,
  formatPercent,
  formatQty,
  formatTry,
} from "./format";

describe("Turkish display formats", () => {
  it("groups lira and rounds to the nearest whole lira", () => {
    expect(formatTry(0)).toBe("0 TL");
    expect(formatTry(1234567)).toBe("1.234.567 TL");
    expect(formatTry(1234567890.49)).toBe("1.234.567.890 TL");
    expect(formatTry(999.5)).toBe("1.000 TL");
  });

  it("puts the percent sign before the rounded percentage", () => {
    expect(formatPercent(0)).toBe("%0");
    expect(formatPercent(0.94)).toBe("%94");
    expect(formatPercent(0.945)).toBe("%95");
    expect(formatPercent(1)).toBe("%100");
  });

  it("uses fixed month names and keeps calendar days independent of time zones", () => {
    expect(formatDate("2026-12-23")).toBe("23 Ara 2026");
    const months = "Oca Şub Mar Nis May Haz Tem Ağu Eyl Eki Kas Ara".split(" ");
    months.forEach((month, index) => {
      const mm = String(index + 1).padStart(2, "0");
      expect(formatDate(`2026-${mm}-01`)).toBe(`1 ${month} 2026`);
    });
  });

  it("formats zero, whole and fractional day counts", () => {
    expect(formatDays(0)).toBe("0 gün");
    expect(formatDays(3)).toBe("3 gün");
    expect(formatDays(2.5)).toBe("2,5 gün");
  });

  it("uses an en dash for ranges and collapses equal endpoints", () => {
    expect(formatDayRange(0, 1)).toBe("0–1 gün");
    expect(formatDayRange(2, 3)).toBe("2–3 gün");
    expect(formatDayRange(2, 2)).toBe("2 gün");
  });

  it("groups quantities and preserves the supplied unit", () => {
    expect(formatQty(0, "adet")).toBe("0 adet");
    expect(formatQty(2000, "koli")).toBe("2.000 koli");
    expect(formatQty(1234567.25, "kg")).toBe("1.234.567,25 kg");
  });
});
