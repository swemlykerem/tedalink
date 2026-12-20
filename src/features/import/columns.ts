import { normalize, type ImportRow } from "@/lib/import-types";
import type { Cell } from "./csv";

export const columns = {
  externalRef: ["Sipariş no", "Fiş No", "Belge No", "Evrak No"],
  supplier: ["Tedarikçi", "Cari Adı", "Cari Ünvanı", "Satıcı", "Firma"],
  taxNumber: ["Vergi no", "VKN", "TCKN", "Vergi numarası"],
  city: ["Tedarikçi ili", "İl", "Şehir"],
  code: ["Malzeme kodu", "Stok Kodu", "Ürün Kodu"],
  material: ["Malzeme", "Stok Adı", "Malzeme Adı", "Ürün Adı", "Açıklama"],
  unit: ["Birim", "Br"],
  qty: ["Sipariş miktarı", "Miktar"],
  unitPriceTry: ["Birim fiyat", "Fiyat", "Birim Fiyat (TL)", "Birim Fiyat (TRY)"],
  orderDate: ["Sipariş tarihi", "Tarih", "Fiş Tarihi"],
  promisedDeliveryDate: ["Söz verilen teslim tarihi", "Teslim Tarihi", "Termin"],
  promisedDispatchDate: ["Söz verilen sevk tarihi", "Planlanan Sevk Tarihi", "Sevk Termini"],
  dispatchDate: ["İrsaliye tarihi", "Sevk Tarihi"],
  deliveryDate: ["Teslim alma tarihi", "Giriş Tarihi", "Kabul Tarihi", "Teslim Alma"],
  waybillQty: ["İrsaliye miktarı", "Sevk Miktarı"],
  acceptedQty: ["Kabul edilen miktar", "Kabul Miktarı"],
  rejectedQty: ["Reddedilen miktar", "Ret Miktarı", "Red Miktarı"],
  invoicedQty: ["Faturalanan miktar", "Fatura Miktarı"],
  unitWeightKg: ["Birim ağırlık (kg)", "Birim Ağırlık", "Ağırlık (kg)"],
  unitVolumeDm3: ["Birim hacim (dm³)", "Birim Hacim", "Birim Hacim (dm3)", "Hacim (dm3)"],
} satisfies Record<keyof ImportRow, string[]>;
export type Field = keyof ImportRow;
export type Mapping = Partial<Record<Field, number>>;
export const fields = Object.keys(columns) as Field[];
export const required: Field[] = [
  "externalRef", "supplier", "material", "unit", "qty", "unitPriceTry", "orderDate", "promisedDeliveryDate",
];

function headerKey(value: Cell) {
  return normalize(String(value ?? "")).replace(/[\s._-]/g, "");
}

export function suggest(header: Cell[]): Mapping {
  const keys = header.map(headerKey);
  const mapping: Mapping = {};
  for (const field of fields) {
    const index = keys.findIndex(key => columns[field].some(name => headerKey(name) === key));
    if (index >= 0) mapping[field] = index;
  }
  return mapping;
}

// Persist column positions for this header only. Never persist file rows or cell text.
function signature(header: Cell[]) {
  let hash = 0;
  for (const c of JSON.stringify(header.map(headerKey))) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) | 0;
  return hash;
}

export function lastMapping(companyId: string, header: Cell[]): Mapping {
  try {
    const saved = JSON.parse(localStorage.getItem("import:" + companyId) ?? "null");
    if (saved?.signature === signature(header) && saved.mapping &&
      Object.values(saved.mapping).every(i => typeof i === "number" && Number.isInteger(i) && i >= 0 && i < header.length)) {
      return saved.mapping;
    }
  } catch { /* Storage can be unavailable in private browsing. */ }
  return suggest(header);
}

export function remember(companyId: string, header: Cell[], mapping: Mapping) {
  try {
    localStorage.setItem("import:" + companyId, JSON.stringify({ signature: signature(header), mapping }));
  } catch { /* The import still works without storage. */ }
}
