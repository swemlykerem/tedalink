// Recognize the retired name in questions and reject all its inflections in generated answers.
const retiredStem = ["B", "plan"].join(" ");
export const retiredPlanName = new RegExp(retiredStem, "i");
export const ALTERNATIVE_WORDING = `Never write '${retiredStem}ı'; say 'alternatif' or 'alternatif tedarikçi'.`;

// Turkish display formatting for the explanation text (server side, locale-independent dates).
const MONTHS = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const money = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 0 });

export function formatTryTr(value: number): string {
  return `${money.format(Math.round(value))} TL`;
}

export function formatPercentTr(rate: number): string {
  return `%${Math.round(rate * 100)}`;
}

export function formatDateTr(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return `${day} ${MONTHS[month - 1]} ${year}`;
}
