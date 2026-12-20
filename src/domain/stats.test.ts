import { describe, expect, it } from "vitest";
import { mean, percentile, shrink } from "./stats";

describe("mean", () => {
  it("averages values and returns zero for an empty sample", () => {
    expect(mean([0, 1, 2, 3])).toBe(1.5);
    expect(mean([])).toBe(0);
  });
});

describe("percentile", () => {
  it("uses numeric nearest ranks without reordering the sample", () => {
    const values = [12, 1, 3, 5, 2];
    expect(percentile(values, 50)).toBe(3);
    expect(percentile(values, 80)).toBe(5);
    expect(percentile(values, 100)).toBe(12);
    expect(percentile(values, 0.1)).toBe(1);
    expect(values).toEqual([12, 1, 3, 5, 2]);
  });

  it("uses the lower middle value for an even sample and the only value for a singleton", () => {
    expect(percentile([3, 8, 2, 4], 50)).toBe(3);
    expect(percentile([7], 80)).toBe(7);
  });

  it("rejects empty samples and invalid percentiles", () => {
    expect(() => percentile([], 50)).toThrow(RangeError);
    for (const p of [-1, 0, 101, NaN]) {
      expect(() => percentile([1], p)).toThrow(RangeError);
    }
  });
});

describe("shrink", () => {
  it("pulls rates toward the prior with less influence as the sample grows", () => {
    expect(shrink(1, 0, 0.8, 5)).toBeCloseTo(0.8);
    expect(shrink(0.4, 5, 0.8, 5)).toBeCloseTo(0.6);
    expect(shrink(1, 5, 0.8, 5)).toBeCloseTo(0.9);
    expect(shrink(1, 45, 0.8, 5)).toBeCloseTo(0.98);
  });
});
