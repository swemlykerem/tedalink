import type { Candidate, CandidateFlag, FreightMode } from "@/domain/types";
import { capabilityLabels } from "@/features/suppliers/messages";
import { formatPercent, formatQty, formatTry } from "@/lib/format";
import type { OfferSort } from "./helpers";

const price = new Intl.NumberFormat("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
export const unitPrice = (value: number, unit: string) => `${price.format(value)} TL / ${unit}`;

export const home = { href: "/uretici", label: "Ana Sayfa" };
export const materials = { href: "/malzemeler", label: "Malzemeler" };
export const flagLabels: Record<CandidateFlag, string> = {
  "needs-approval": "Müşteri onayı gerekir",
  "price-unknown": "Fiyat bilinmiyor",
  "capacity-unconfirmed": "Kapasite teyitsiz",
  "capacity-insufficient": "Kapasite yetersiz",
  "misses-date": "Tarihi kaçırabilir",
  "low-data": "Az veri",
};

/** One plain sentence per warning, shown when the buyer opens the warning row. */
export const flagHints: Record<CandidateFlag, string> = {
  "needs-approval": "Yeni tedarikçi için müşterinin parça onayı (PPAP) gerekir; bu süre teslimata eklenir.",
  "price-unknown": "Bu tedarikçinin fiyatını bilmiyoruz; karşılaştırmak için teklif iste.",
  "capacity-unconfirmed": "Tedarikçi bu hafta bu miktarı gönderebileceğini henüz onaylamadı.",
  "capacity-insufficient": "Tedarikçinin bildirdiği haftalık kapasite istenen miktardan az.",
  "misses-date": "Geçmiş teslim sürelerine göre istenen tarihten sonra gelebilir.",
  "low-data": "Puan az sayıda teslimata dayanıyor; tahmin daha belirsiz.",
};

export const availabilityLabels: Record<Candidate["availability"]["status"], string> = {
  confirmed: "Teyitli", declared: "Beyan edilmiş", unknown: "Bilinmiyor", insufficient: "Yetersiz",
};

const freightLabels: Record<FreightMode, string> = {
  parcel: "kargo", ltl: "parsiyel", ftl: "komple araç",
};

export const vehicles = { truck: "kamyon", semi: "tır", van: "kamyonet" };

export const sortLabels: Record<OfferSort, string> = {
  recommended: "Önerilen",
  total: "En düşük toplam",
  arrival: "En hızlı varış",
  probability: "En yüksek zamanında olasılığı",
  score: "En yüksek puan",
  distance: "En yakın",
};

const distance = (km: number) => km === 0 ? "aynı şehir" : formatQty(km, "km");

export function freightMinimum({ mode, costTry, breakdown }: Candidate["freight"]) {
  return breakdown && breakdown.minimumAdjustment > 0
    ? `${freightLabels[mode]} asgari ücret ${formatTry(costTry)}` : null;
}

export const messages = {
  capabilities: capabilityLabels,
  all: "Tümü",
  noMaterials: "Kayıtlı malzeme yok",
  noMaterialsText: "Yeni malzemeler eklendiğinde burada görebilirsin.",
  home: "Ana sayfaya dön",
  supplierCount: (all: number, own: number) => `${all} tedarikçi · ${own} kendi tedarikçin`,
  lastPrice: "Son fiyatın",
  noPurchase: "Henüz alım yok",
  openOrders: (n: number) => `${n} açık sipariş`,
  missing: "Malzeme bulunamadı",
  missingText: "Listeden başka bir malzeme seç.",
  back: "Malzemelere dön",
  approval: "Bu malzemede tedarikçi değişikliği müşteri onayı (PPAP) gerektirir; onaysız teklifler ayrıca işaretlenir.",
  quantity: "Miktar",
  positiveQuantity: "Sıfırdan büyük bir miktar gir.",
  date: "Teslim tarihi",
  network: "Ağdaki tedarikçiler",
  update: "Teklifleri güncelle",
  changed: "Yeni miktar, tarih veya tedarikçi kapsamı için teklifleri güncelle.",
  offersError: "Teklifler yüklenemedi.",
  filters: "Filtreler",
  relation: "İlişki",
  ownFilter: "Kendi tedarikçilerim",
  approvedFilter: "Yalnız onaylılar",
  confirmedFilter: "Kapasitesi teyitli",
  onTimeFilter: "Tarihe yetişenler",
  pricedFilter: "Fiyatı bilinenler",
  clear: "Filtreleri temizle",
  count: (n: number) => `${n} teklif`,
  sort: "Teklifleri sırala",
  noResults: "Teklif bulunamadı",
  broaden: "Daha fazla teklif görmek için filtreleri değiştir.",
  revise: "Miktarı, tarihi veya tedarikçi kapsamını değiştirip tekrar dene.",
  own: "Kendi tedarikçin",
  fromNetwork: "Ağdan",
  approved: "Onaylı",
  score: "Puan",
  networkScore: "Ağ puanı",
  deliveries: (n: number) => `(${n} teslimat)`,
  tooFewBuyers: "En az 3 alıcı gerekir",
  noDeliveries: "Teslimat yok",
  total: "Beklenen toplam",
  arrival: "Ne zaman",
  downtimeTile: "Duruş riski",
  zeroDowntime: "Yok",
  quoteRequired: "Teklif gerekli",
  distance,
  freight: (quote: Candidate["freight"]) => {
    const { costTry, mode, distanceKm, vehicleType } = quote;
    const minimum = freightMinimum(quote);
    const charge = minimum ? `· ${minimum} (${distance(distanceKm)})`
      : `${formatTry(costTry)} (${freightLabels[mode]}, ${distance(distanceKm)})`;
    return `Nakliye ${charge}` + (vehicleType ? ` · ${vehicles[vehicleType]}` : "");
  },
  timely: (probability: number) => `${formatPercent(probability)} zamanında`,
  downtime: "Beklenen duruş",
  capacity: "Kapasite",
  updated: "Son güncelleme",
  details: "Teklif ayrıntıları",
  warningMore: (n: number) => `+${n}`,
  warningsShow: "Uyarıları göster",
  warningsHide: "Uyarıları gizle",
  profileWarning: (message: string) => message.replace(/(\d{4})-(\d{2})-(\d{2})/, date => {
    const [year, month, day] = date.split("-");
    const months = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
    return `${Number(day)} ${months[Number(month) - 1]} ${year}`;
  }).replace(" tarihinde bitiyor", "'da bitiyor"),
  expiredBeforeDelivery: "Sertifika teslimden önce bitiyor",
  matchedCapabilities: "Yetenek eşleşmesi",
  materialCost: "Malzeme tutarı",
  add: "Sepete ekle",
  inBasket: "Sepette · Sepete git",
  ask: "Hemen sor",
  sent: "Talep gönderildi",
  requestError: "Talep gönderilemedi.",
  seeAsSupplier: (name: string) => `${name} olarak yanıtla →`,
  basket: "Talep sepeti",
  empty: "Talep sepetin boş",
  emptyText: "Malzemeleri incele ve teklif almak istediğin tedarikçileri sepetine ekle.",
  browse: "Malzemeleri incele",
  remove: (supplier: string, material: string) => `${supplier} · ${material} talebini kaldır`,
  snapshot: "Sepete eklerken",
  estimateNote: "Tutar ve teslim olasılığı, teklifi sepete eklediğin andaki tahminlerdir.",
  summary: "Talep özeti",
  counts: (suppliers: number, groups: number) => `${suppliers} tedarikçi · ${groups} malzeme`,
  subtotal: "Fiyatı bilinenlerin tahmini toplamı",
  note: "Talep, tedarikçiye müsaitlik ve teklif sorusu olarak gider; sipariş değildir.",
  send: (n: number) => `Talepleri gönder (${n})`,
  sending: "Gönderiliyor",
  delivered: "Gönderildi",
  success: (n: number) => `${n} talep gönderildi`,
};
