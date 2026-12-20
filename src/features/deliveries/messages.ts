import type { BadgeVariant } from "@/components/ui";
import { messages as risk } from "@/features/risk/messages";
import type { DeliveryStatus } from "@/lib/api-types";
import type { Stage } from "./stages";

export const stageLabels = {
  received: "Sipariş alındı",
  production: "Üretimde",
  inspection: "Kalite kontrolde",
  packed: "Paketlendi",
  dispatched: "Yolda",
  delivered: "Teslim edildi",
} satisfies Record<Stage, string>;

export const stageCopy = {
  title: "Siparişler",
  stage: "Aşama",
  sample: "Numune siparişi",
  history: "Aşama geçmişi",
  correction: "Düzeltme",
  correct: "Önceki aşamaya dön",
  backTo: (label: string) => `Düzelt · ${label}`,
  next: (label: string) => `İlerle · ${label}`,
  receipt: "Teslim alındı",
  receivedQty: "Teslim alınan miktar",
  rejectedQty: "Reddedilen miktar (isteğe bağlı)",
  invalidRejects: "Ret miktarı teslim alınan miktarı aşamaz.",
  confirm: "Teslim aldığını onayla",
  wait: "Alıcı teslim aldığında sipariş kapanır.",
  reason: "Düzeltme nedeni",
  note: "Not (isteğe bağlı)",
  cancel: "Vazgeç",
  saved: "Aşama güncellendi.",
  delivered: "Teslim aldığını onayladın.",
  failed: "Aşama kaydedilemedi. Tekrar dene.",
  close: "Kapat",
  details: "Sipariş detayı",
  loading: "Aşamalar yükleniyor",
};

export const supplyLabels = {
  declined: "Tedarikçi gönderemiyor",
  covered: risk.planCovered,
};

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
  noIssues: "Sorun yok",
  quantityIssue: "Miktar uyuşmuyor",
  rejected: "Reddedilen miktar",
  empty: "Henüz teslimat yok.",
  noMatch: "Eşleşen sipariş yok.",
};
