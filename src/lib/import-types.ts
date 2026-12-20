import { z } from "zod";
import type { MaterialCategory } from "@/domain/types";

export const maxRows = 20_000;
export const units = ["adet", "kg", "lt", "koli", "rulo", "palet"] as const;

export function normalize(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/ı/g, "i")
    .trim().replace(/\s+/g, " ");
}

const text = z.string().trim().min(1).max(255).regex(/^[^\0]+$/);
const date = z.iso.date().refine(value => value >= "1900-01-01");
const amount = z.number().nonnegative().max(Number.MAX_SAFE_INTEGER);
const positive = amount.positive();

export const importRow = z.strictObject({
  externalRef: text,
  supplier: text,
  taxNumber: z.string().regex(/^\d{10,11}$/).optional(),
  city: text.optional(),
  code: text.optional(),
  material: text,
  unit: z.enum(units),
  qty: positive,
  unitPriceTry: amount,
  orderDate: date,
  promisedDeliveryDate: date,
  promisedDispatchDate: date,
  dispatchDate: date.optional(),
  deliveryDate: date.optional(),
  waybillQty: amount.optional(),
  acceptedQty: amount.optional(),
  rejectedQty: amount.optional(),
  invoicedQty: amount.optional(),
  unitWeightKg: positive.optional(),
  unitVolumeDm3: positive.optional(),
});

export type ImportRow = z.infer<typeof importRow>;
export type MaterialChoice = { key: string; category: MaterialCategory; requiresApproval: boolean };
export type ImportCounts = {
  newSuppliers: number;
  existingSuppliers: number;
  newMaterials: number;
  existingMaterials: number;
  newOrders: number;
  updatedOrders: number;
  deliveries: number;
};
export type Preview = {
  counts: ImportCounts;
  materials: { key: string; name: string; code?: string }[];
  warnings: { missingCity: string[]; missingWeight: string[] };
};
