import type { IsoDate } from "@/domain/types";

const lira = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("tr-TR", {
  style: "percent",
  maximumFractionDigits: 0,
});
const decimal = new Intl.NumberFormat("tr-TR");
const months = [
  "Oca", "Şub", "Mar", "Nis", "May", "Haz",
  "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara",
];

export function formatTry(n: number) {
  return `${lira.format(n)} TL`;
}

export function formatPercent(rate: number) {
  return percent.format(rate);
}

export function formatDate(iso: IsoDate) {
  const [year, month, day] = iso.split("-");
  return `${Number(day)} ${months[Number(month) - 1]} ${year}`;
}

export function formatDays(n: number) {
  return `${decimal.format(n)} gün`;
}

export function formatDayRange(a: number, b: number) {
  return a === b ? formatDays(a) : `${decimal.format(a)}–${formatDays(b)}`;
}

export function formatQty(n: number, unit: string) {
  return `${decimal.format(n)} ${unit}`;
}
