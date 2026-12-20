import type { BadgeVariant } from "@/components/ui";
import type { DeliveryStatus } from "@/lib/api-types";

export const statuses = {
  delivered: { label: "Teslim edildi", variant: "good" },
  "delivered-late": { label: "Geç teslim", variant: "warn" },
  "in-transit": { label: "Yolda", variant: "info" },
  preparing: { label: "Hazırlanıyor", variant: "neutral" },
  late: { label: "Gecikti", variant: "bad" },
} satisfies Record<DeliveryStatus, { label: string; variant: BadgeVariant }>;

export const filters = {
  all: "Tümü",
  late: "Geciken",
  "in-transit": statuses["in-transit"].label,
  preparing: statuses.preparing.label,
  delivered: statuses.delivered.label,
};

export const messages = {
  home: "Ana sayfa",
  title: "Siparişler ve teslimatlar",
  clear: "Filtreleri temizle",
  suggestion: "Başka bir malzeme veya tedarikçi ara.",
  start: "İlk talebin için malzemeleri incele.",
  materials: "Malzemeleri gör",
  search: "Tedarikçi veya malzeme ara",
  filter: "Teslimat durumu",
  order: "Sipariş no",
  supplier: "Tedarikçi",
  material: "Malzeme",
  quantity: "Miktar",
  promised: "Söz verilen teslim",
  dispatch: "Sevk",
  delivery: "Teslim",
  status: "Durum",
  delay: "Gecikme (gün)",
  issues: "Miktar/kalite",
  quantityIssue: "Miktar uyuşmuyor",
  rejected: "Reddedilen miktar",
  empty: "Henüz teslimat yok.",
  noMatch: "Eşleşen sipariş yok.",
};
