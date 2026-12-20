export function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Nearest rank, preserving the caller's sample order. */
export function percentile(values: number[], p: number): number {
  if (values.length === 0) throw new RangeError("A percentile needs at least one value");
  if (!(p > 0 && p <= 100)) throw new RangeError("Percentile must be in (0, 100]");

  const sorted = [...values].sort((a, b) => a - b);
  const rank = Math.ceil((p * sorted.length) / 100);
  return sorted[Math.max(0, Math.min(rank - 1, sorted.length - 1))];
}

export function shrink(rate: number, n: number, prior: number, strength: number): number {
  return (n * rate + strength * prior) / (n + strength);
}
