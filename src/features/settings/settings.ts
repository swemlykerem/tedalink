const dollars = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatBudget(spent: number, cap: number) {
  return `Harcanan: $${dollars.format(spent)} / $${dollars.format(cap)}`;
}

export function parseCost(input: string) {
  const cost = Number(input);
  return Number.isFinite(cost) && cost > 0 ? cost : null;
}
