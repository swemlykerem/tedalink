import type { AvailabilityStatus, DisputeStatus, SupplierScore } from "@/domain/types";
import type { DeliveryStatus } from "@/lib/api-types";
import { formatDate, formatDays } from "@/lib/format";
import type { BasisFilter, RequestTab } from "./helpers";

export const requestLabels: Record<AvailabilityStatus, string> = {
  pending: "Yanıt bekliyor", confirmed: "Onaylandı", declined: "Reddedildi",
};

export const tabLabels: Record<RequestTab, string> = {
  pending: "Yanıt bekleyen", confirmed: "Onaylanan", declined: "Reddedilen", all: "Tümü",
};

export const emptyTabs: Record<RequestTab, string> = {
  pending: "Yanıt bekleyen talep yok",
  confirmed: "Henüz talep onaylamadın",
  declined: "Henüz talep reddetmedin",
  all: "Henüz talep yok",
};

export const deliveryLabels: Record<DeliveryStatus, string> = {
  delivered: "Zamanında",
  "delivered-late": "Geç teslim",
  "in-transit": "Yolda",
  preparing: "Hazırlanıyor",
  late: "Gecikti",
};

export const basisLabels: Record<BasisFilter, string> = {
  all: "Tümü", late: "Geç teslim", issues: "Miktar-kalite sorunu",
};

export const disputeLabels: Record<DisputeStatus, string> = {
  open: "Açık", accepted: "Kabul edildi", rejected: "Reddedildi",
};

export const confidenceLabels: Record<SupplierScore["confidence"], string> = {
  low: "Düşük güven", medium: "Orta güven", high: "Yüksek güven",
};

export function orderLabel(id: string) {
  return `Sipariş ${id.replace(/^po-(\d+)$/, "$1")}`;
}

export const messages = {
  home: "Ana Sayfa",
  loadError: "Tedarikçi bilgileri yüklenemedi.",
  saveError: "İşlem kaydedilemedi.",
  retry: "Tekrar dene",
  requests: "Gelen talepler",
  noRequests: "Alıcılardan yeni bir talep geldiğinde burada göreceksin.",
  otherRequests: "Diğer taleplerini görmek için tümüne bak.",
  showAll: "Tümünü göster",
  neededBy: (date: string) => `İhtiyaç ${formatDate(date)}`,
  remaining: (days: number) => `${formatDays(days)} kaldı`,
  created: "Talep tarihi",
  qty: "Miktar",
  dispatch: "Sevk tarihi",
  confirm: "Onayla",
  decline: "Reddet",
  confirmed: (qty: string, date: string) => `Onaylandı: ${qty}, sevk ${formatDate(date)}`,
  score: "Puanım",
  network: "Ağ puanı",
  viewScore: "Puanını gör",
  hidden: "Ağ puanın en az 3 alıcı olunca görünür",
  sample: (buyers: number, deliveries: number) =>
    `${buyers.toLocaleString("tr-TR")} alıcı · ${deliveries.toLocaleString("tr-TR")} teslimat`,
  onTime: "Zamanında teslim",
  averageDelay: "Ortalama gecikme",
  accuracy: "Miktar doğruluğu",
  quality: "Kalite kabul",
  note: "Puanın tamamlanan teslimatlardan hesaplanır. Zamanında teslimin ağırlığı %40. Gecikme, miktar doğruluğu ve kalite kabulünün her biri %20 ağırlık taşır.",
  how: "Puanın nasıl hesaplanır",
  scoreBasis: "Puanın dayanağı",
  noDeliveries: "Henüz teslimat kaydı yok",
  deliveriesHint: "Teslimatlar tamamlandıkça kayıtlarını burada görebilirsin.",
  noMatches: "Bu filtreye uygun teslimat yok",
  clearFilter: "Diğer teslimatlarını görmek için filtreyi kaldır.",
  latest: (count: number) => `Son ${count} teslimat`,
  buyer: "Alıcı",
  material: "Malzeme",
  promised: "Söz verilen",
  delivered: "Teslim",
  status: "Durum",
  late: "Gecikme",
  issues: "Miktar/kalite",
  quantityIssue: "Miktar uyuşmuyor",
  rejected: "Ret",
  noIssues: "Sorun yok",
  dispute: "İtiraz et",
  disputeReason: "İtiraz nedeni",
  minimum: "En az 10 karakter yaz.",
  send: "Gönder",
  cancel: "Vazgeç",
  received: "İtirazın alındı",
  close: "Kapat",
  disputeState: {
    open: "İtiraz açık",
    accepted: "Kabul edildi · puandan çıktı",
    rejected: "Reddedildi",
  },
  disputeTitle: (orderId: string, material: string, promised: string) =>
    `${orderLabel(orderId)} · ${material} · söz verilen ${promised}`,
  disputeIntro: "Bu kayıtta yanlış olanı yaz. Alıcı itirazını görür; kabul ederse kayıt puanından çıkar.",
  quickReasons: [
    "Teslim tarihi yanlış girilmiş.",
    "Teslim edilen miktar yanlış girilmiş.",
    "Ret miktarı yanlış girilmiş.",
  ],
  quickReasonsLabel: "Hazır gerekçe",
  improve: "Yapay zekâyla düzenle",
  improving: "Düzenleniyor…",
  improveHint: "Birkaç kelime yaz; kayıttaki bilgilerle net bir itiraz metnine çevirelim.",
  improved: "Metin kayıttaki bilgilerle düzenlendi. Göndermeden önce kontrol et.",
  improvedTemplate: "Metin şablonla düzenlendi. Göndermeden önce kontrol et.",
  improveError: "Metin düzenlenemedi. Tekrar dene.",
  disputes: "İtirazlarım",
  noDisputes: "Henüz itirazın yok",
  disputeHint: "Teslimat kayıtlarında bir hata varsa ilgili satırdan itiraz edebilirsin.",
  viewBasis: "Puanın dayanağını gör",
};
