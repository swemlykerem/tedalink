import type { BadgeVariant } from "@/components/ui";
import { scoringConfig } from "@/domain/config";
import type { CapacitySource, DisputeStatus, SupplierScore } from "@/domain/types";
import type { SupplierDetailResponse, SupplierListItem } from "@/lib/api-types";

type BadgeLabel = { label: string; variant: BadgeVariant };

export const relations = {
  own: { label: "Kendi tedarikçin", variant: "info" },
  network: { label: "Ağdan", variant: "neutral" },
} satisfies Record<SupplierListItem["relation"], BadgeLabel>;

export const approvals = {
  approved: { label: "Onaylı", variant: "good" },
  pending: { label: "Onay bekliyor", variant: "warn" },
  "not-approved": { label: "Onaysız", variant: "bad" },
  none: { label: "—", variant: "neutral" },
} satisfies Record<SupplierDetailResponse["materials"][number]["approval"], BadgeLabel>;

export const disputeStatuses = {
  open: { label: "Açık", variant: "warn" },
  accepted: { label: "Kabul edildi", variant: "good" },
  rejected: { label: "Reddedildi", variant: "bad" },
} satisfies Record<DisputeStatus, BadgeLabel>;

export const confidence = {
  low: "Düşük güven", medium: "Orta güven", high: "Yüksek güven",
} satisfies Record<SupplierScore["confidence"], string>;

export const sources = {
  "supplier-confirmed": "teyitli", "supplier-declared": "beyan",
} satisfies Record<CapacitySource, string>;

export const hiddenReasons = {
  "too-few-buyers": `En az ${scoringConfig.networkMinBuyers} alıcı gerekir`,
  "no-deliveries": "Teslimat yok",
} satisfies Record<NonNullable<SupplierScore["hiddenReason"]>, string>;

export const filters = { all: "Tümü", own: "Kendi", network: "Ağdan" };

export const companyTypes = {
  manufacturer: "Üretici",
  distributor: "Distribütör",
  subcontractor: "Fason işleyici",
} satisfies Record<NonNullable<SupplierListItem["companyType"]>, string>;

export const capabilityLabels: Record<string, string> = {
  "oluklu-kesim": "Oluklu kesim",
  baski: "Baskı",
  enjeksiyon: "Düğme enjeksiyonu",
  kaynak: "Ultrasonik kumaş kaynağı",
  "cinko-nikel": "Reaktif boyama",
  pasivasyon: "Renk sabitleme",
  "kalinlik-olcumu": "Renk ölçümü",
  "tuz-puskurtme": "Haslık testi",
  "soguk-dovme": "Düğme presi",
  "dis-haddeleme": "Düğme kaplama",
  "kilavuz-cekme": "Fermuar montajı",
  "kesme-sivisi": "Yumuşatıcı üretimi",
  "kaynak-teli": "İplik bükümü",
  "strec-film": "Streç film",
  "ahsap-palet": "Ahşap palet",
  "bilyali-rulman": "Bilyalı rulman",
  "rulman-secimi": "Rulman seçimi",
  "rulman-montaji": "Rulman montajı",
  islah: "Taş yıkama",
  menevisleme: "Enzim yıkama",
  "gerilim-giderme": "Ağartma",
  "sertlik-olcumu": "Çekme dayanımı testi",
};

export const messages = {
  capabilities: capabilityLabels,
  capabilityTitle: "Yetenekler",
  certificates: "Sertifikalar",
  verified: "Doğrulandı",
  declared: "Beyan",
  noCertificates: "Sertifika bilgisi yok.",
  productServices: "Ürün ve hizmetler",
  companyInfo: "Firma bilgileri",
  joined: "Portalda",
  notJoined: "Portala katılmadı: bilgiler beyana dayalı",
  founded: (year: number) => `Kuruluş ${year}`,
  home: "Ana sayfa",
  title: "Tedarikçiler",
  scoreHelp: "Puan nasıl hesaplanır?",
  showAll: "Tüm tedarikçileri gör",
  suggestion: "Diğer tedarikçileri görmek için filtreyi kaldır.",
  start: "Malzemelerden tedarikçi arayabilirsin.",
  viewMaterial: "Malzemeyi gör",
  action: "İşlem",
  note: "Puan yalnızca ölçülebilir teslimat kayıtlarından hesaplanır.",
  name: "Tedarikçi",
  city: "Şehir",
  relation: "İlişki",
  companyScore: "Senin puanın",
  networkScore: "Ağ puanı",
  deliveries: "teslimat",
  insufficient: "Yetersiz veri",
  materials: "Malzemeler",
  openDisputes: "Açık itiraz",
  noOpenDisputes: "Açık itiraz yok",
  view: "Tedarikçiyi gör",
  empty: "Henüz tedarikçi yok.",
  noMatch: "Eşleşen tedarikçi yok.",
  privacy: "Şahıs şirketi: puanı kişisel veri sayılır (KVKK)",
  onTime: "Zamanında teslim",
  delay: "Gecikme",
  average: "ort.",
  day: "gün",
  quantity: "Miktar doğruluğu",
  quality: "Kalite kabul",
  monthly: "Aylık teslimatlar",
  material: "Malzeme",
  approval: "Onay",
  prep: "Hazırlık süresi",
  workdays: "iş günü",
  capacity: "Kapasite",
  updated: "Güncelleme",
  price: "Son fiyatın",
  noMaterials: "Malzeme yok.",
  recent: "Son teslimatlar",
  disputes: "İtirazlar",
  noDisputes: "Bu tedarikçiden henüz itiraz gelmedi. Geldiğinde burada inceleyebilirsin.",
  accept: "Kabul et",
  reject: "Reddet",
  acceptHint: "Kabul edersen bu kayıt puandan çıkar.",
  acceptedNote: "Kayıt puandan çıkarıldı.",
  rejectedNote: "Kayıt puanda kalıyor.",
  reason: "Ret gerekçesi (isteğe bağlı)",
  reply: "Ret gerekçesi",
  quantityIssue: "Miktarlar uyuşmuyor",
  viewScores: "Puanları gör",
  decideError: "Karar kaydedilemedi. Tekrar dene.",
  promisedOn: "söz",
  deliveredOn: "teslim",
  lateWord: "gecikme",
  rejectedWord: "ret",
};
