import { importRow, maxRows, normalize, units, type ImportRow } from "@/lib/import-types";
import { columns, fields, required, type Field, type Mapping } from "./columns";
import type { Cell, FileRow } from "./csv";

const messages = {
  required: "Bu alanı doldur.",
  number: "Geçerli bir sayı gir. Negatif değer kullanma.",
  positive: "Sıfırdan büyük bir sayı gir.",
  date: "Geçerli bir tarih gir. Örneğin 20.12.2026.",
  unit: (value: string) => `“${value}” birimi tanınmadı. Desteklenen birimler: ${units.join(", ")}.`,
  taxNumber: "Vergi no 10 veya 11 rakam olmalı.",
  text: "En fazla 255 karakterlik bir metin gir.",
  conflict: "Bu siparişin parça teslimlerinde bu alan aynı olmalı.",
  limit: "En fazla 20.000 veri satırı seç.",
  headings: ["Satır", "Sütun", "Hata"],
};

export type RowError = { number: number; column: string; message: string };
type Part = { number: number; row: ImportRow };

export function parseNumber(cell: Cell) {
  if (typeof cell === "number") return cell;
  const value = String(cell).trim();
  if (/^[+-]?\d{1,3}(?:\.\d{3})+,\d+$/.test(value)) return Number(value.replaceAll(".", "").replace(",", "."));
  if (/^[+-]?\d+(?:[.,]\d+)?$/.test(value)) return Number(value.replace(",", "."));
  return NaN;
}

export function parseDate(cell: Cell): string | undefined {
  if (cell instanceof Date) return Number.isFinite(cell.getTime()) ? cell.toISOString().slice(0, 10) : undefined;
  const value = String(cell).trim();
  if (/^\d+(?:[.,]\d+)?$/.test(value)) {
    const day = Math.floor(Number(value.replace(",", ".")));
    // Excel counts a fictitious leap day in 1900 as serial 60.
    if (day < 1 || day === 60 || day > 2958465) return;
    return new Date(Date.UTC(1899, 11, day < 60 ? 31 : 30) + day * 86400000).toISOString().slice(0, 10);
  }
  const local = /^(\d{1,2})([./])(\d{1,2})\2(\d{4})$/.exec(value);
  const iso = local ? [local[4], local[3].padStart(2, "0"), local[1].padStart(2, "0")].join("-") : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return;
  const date = new Date(iso);
  return Number.isFinite(date.getTime()) && date.toISOString().startsWith(iso) ? iso : undefined;
}

export function parseUnit(cell: Cell) {
  const unit = normalize(String(cell));
  if (["ad", "adet", "pcs", "ade"].includes(unit)) return "adet";
  if (["kg", "kilo", "kilogram"].includes(unit)) return "kg";
  if (["lt", "l", "litre"].includes(unit)) return "lt";
  return units.find(value => value === unit);
}

const quantities = ["waybillQty", "acceptedQty", "rejectedQty", "invoicedQty"] as const;
const positive: Field[] = ["qty", "unitWeightKg", "unitVolumeDm3"];
const numeric: Field[] = [...positive, ...quantities, "unitPriceTry"];

function parseCell(field: Field, cell: Cell) {
  if (numeric.includes(field)) return parseNumber(cell);
  if (field.endsWith("Date")) return parseDate(cell) ?? "";
  if (field === "unit") return parseUnit(cell) ?? String(cell).trim();
  return String(cell).trim();
}

function errorText(field: Field, value: unknown) {
  if (value === undefined) return messages.required;
  if (field === "unit") return messages.unit(String(value));
  if (field === "taxNumber") return messages.taxNumber;
  if (field.endsWith("Date")) return messages.date;
  if (positive.includes(field)) return messages.positive;
  if (numeric.includes(field)) return messages.number;
  return messages.text;
}

function conflict(parts: Part[]): Field | undefined {
  for (const field of ["supplier", "taxNumber", "material", "code", "unit", "qty"] as const) {
    const values = new Set(parts.flatMap(({ row }) => row[field] === undefined ? [] : [normalize(String(row[field]))]));
    if (values.size > 1) return field;
  }
}

function combine(parts: Part[]): ImportRow {
  const result = { ...parts[0].row };
  for (const field of ["code", "taxNumber", "city", "unitWeightKg", "unitVolumeDm3"] as const) {
    const source = parts.find(p => p.row[field] !== undefined);
    if (source) Object.assign(result, { [field]: source.row[field] });
  }
  for (const field of quantities) {
    const values = parts.flatMap(({ row }) => row[field] ?? []);
    if (values.length) result[field] = Number(values.reduce((sum, n) => sum + n, 0).toPrecision(15));
  }
  result.dispatchDate = parts.flatMap(({ row }) => row.dispatchDate ?? []).sort()[0];
  let received = 0;
  const receipts = parts.map(p => p.row).filter(row => row.deliveryDate)
    .sort((a, b) => a.deliveryDate! < b.deliveryDate! ? -1 : a.deliveryDate! > b.deliveryDate! ? 1 : 0);
  for (const row of receipts) {
    result.deliveryDate = row.deliveryDate;
    received += row.acceptedQty ?? row.waybillQty ?? 0;
    if (Number(received.toPrecision(15)) >= result.qty) break;
  }
  return result;
}

export function checkRows(data: FileRow[], mapping: Mapping) {
  if (data.length > maxRows) throw new Error(messages.limit);
  const errors: RowError[] = [];
  const groups = new Map<string, Part[]>();
  for (const { cells, number } of data) {
    const values: Partial<Record<Field, unknown>> = {};
    for (const field of fields) {
      const index = mapping[field];
      const cell = index === undefined ? null : cells[index];
      if (cell != null && String(cell).trim()) values[field] = parseCell(field, cell);
    }
    values.promisedDispatchDate ??= values.promisedDeliveryDate;
    const parsed = importRow.safeParse(values);
    if (!parsed.success) {
      for (const field of new Set(parsed.error.issues.map(issue => issue.path[0] as Field))) {
        if (field === "promisedDispatchDate" && !String(cells[mapping[field] ?? -1] ?? "").trim()) continue;
        errors.push({ number, column: columns[field][0], message: errorText(field, values[field]) });
      }
      continue;
    }
    const row = parsed.data;
    const parts = groups.get(row.externalRef) ?? [];
    parts.push({ number, row });
    groups.set(row.externalRef, parts);
  }
  const rows: ImportRow[] = [];
  for (const parts of groups.values()) {
    if (parts.length === 1) { rows.push(parts[0].row); continue; }
    const mismatch = conflict(parts);
    if (!mismatch) { rows.push(combine(parts)); continue; }
    for (const { number } of parts) errors.push({ number, column: columns[mismatch][0], message: messages.conflict });
  }
  errors.sort((a, b) => a.number - b.number);
  return { rows, errors, excluded: new Set(errors.map(e => e.number)).size };
}

export function canCheck(mapping: Mapping) {
  const values = Object.values(mapping).filter(i => i !== undefined);
  return required.every(key => mapping[key] !== undefined) && values.length === new Set(values).size;
}

export function errorCsv(errors: RowError[]) {
  const rows = [messages.headings, ...errors.map(e => [String(e.number), e.column, e.message])];
  return "\uFEFF" + rows.map(row => row.map(s => '"' + s.replaceAll('"', '""') + '"').join(";")).join("\r\n");
}
