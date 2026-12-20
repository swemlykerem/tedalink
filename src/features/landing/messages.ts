import { savingTry } from "@/features/assistant/helpers";
import { formatDate, formatDays, formatPercent, formatQty, formatTry } from "@/lib/format";

export const departments = [
  { name: "automotive", label: "Otomotiv" },
  { name: "metal", label: "Metal" },
  { name: "textile", label: "Tekstil" },
  { name: "food", label: "Gıda" },
  { name: "plastics-chemicals", label: "Plastik ve kimya" },
  { name: "electrical", label: "Elektrik" },
  { name: "packaging", label: "Ambalaj" },
  { name: "industrial-supplies", label: "Endüstriyel malzemeler" },
] as const;

export const sections = {
  steps: { id: "nasil-calisir", label: "Nasıl çalışır" },
  buyer: { id: "ureticiler", label: "Üreticiler için" },
  supplier: { id: "tedarikciler", label: "Tedarikçiler için" },
  trust: { id: "guven", label: "Güven" },
};

export const copy = {
  nav: "Sayfa bölümleri",
  home: "Sayfa başına dön",
  signIn: "Giriş yap",
  signUp: "Hesap oluştur",
  tryExample: "Örnek hesapla dene",
  tryTitle: "Üretici veya tedarikçi olarak dene.",
  tryText: "Örnek bir hesap seç. Üretici olarak riskli siparişleri gör veya tedarikçi olarak gelen talepleri yanıtla.",
  product: "Tedalink",
  headline: "Hat durmasın.",
  focus: "Otomotiv yan sanayi için tedarik riski yönetimi.",
  intro: "Tedarikçin geciktiğinde malzemeyi kimin, ne zaman ve kaça getirebileceğini gör.",
  statement: "Hangi sipariş üretimi aksatabilir?",
  explanation: "Tedalink, firmanın teslimat kayıtlarından riskli siparişleri belirler. Beklemenin bedelini hesaplar ve sana bir B planı sunar.",
  close: "Kapat",
  details: "Ayrıntıları aç",
  trustTitle: "Ticari verilerin sana ait.",
  start: "İlk adım, firmanı eklemek.",
  startText: "Hesabını oluştur, e-posta adresini doğrula ve firmanı kaydet.",
};

// Snapshot of the example company's corrugated box request.
const daily = 240_000;
const days = 6;
const freight = 1_800;
const material = 36_400;
const downtime = 0;
export const example = {
  label: "Örnek şirket",
  supplier: "İnegöl Ambalaj",
  order: `${formatQty(2000, "oluklu koli")} · ${formatDate("2026-12-23")}`,
  arrival: `22–23 Ara · ${formatPercent(0.95)} yetişme olasılığı`,
  totalLabel: "Beklenen toplam",
  total: formatTry(material + freight + downtime),
  saving: formatTry(savingTry(days * daily, downtime, freight)),
  daily: `Örnek şirket: günlük duruş bedeli ${formatTry(daily)}`,
  wait: `Beklersen (${formatDays(days)})`,
  waitCost: formatTry(days * daily),
  backup: "B planıyla",
  backupCost: formatTry(downtime),
  downtime: "Beklenen duruş maliyeti",
  score: 95,
  deliveries: "25 teslimat",
  rates: [
    { label: "Zamanında teslim", value: 0.93 },
    { label: "Miktar doğruluğu", value: 0.92 },
    { label: "Kalite kabul oranı", value: 0.99 },
  ],
};

export const cards = {
  risk: {
    title: "Gecikmeyi hat durmadan fark et.",
    detail: "Risk merkezinde teslim tarihi yaklaşan siparişleri incele. Tedarikçinin kapasitesi yetmiyorsa hangi malzeme için harekete geçmen gerektiğini gör.",
  },
  cost: {
    title: `Olası tasarruf ${example.saving}`,
    detail: `Örnek şirketin koli siparişi için beklenen gecikme ${formatDays(days)}. Günlük duruş bedeli ${formatTry(daily)} olduğu için beklemenin maliyeti ${example.waitCost}. İnegöl Ambalaj ile beklenen duruş maliyeti ${example.backupCost}. Nakliyeyi de düşünce olası tasarruf ${example.saving}. Malzeme bedeli bu karşılaştırmaya dahil değil.`,
  },
  offer: {
    title: "B planın",
    detail: `Örnek şirketin son alış fiyatıyla koliler ${formatTry(material)}, tahmini nakliye ${formatTry(freight)} tutuyor. Beklenen duruş maliyetiyle birlikte toplam ${example.total}. Fiyatını bilmediğin tedarikçiden teklif isteyebilirsin.`,
  },
  score: {
    title: "Tedarikçi puanı",
    detail: "Puan, tamamlanan teslimatlarda dört ölçüye dayanır. Zamanında teslim oranı, gecikme süresi, miktar doğruluğu ve kalite kabul oranı birlikte hesaba katılır. Tedarikçi her kaydı inceleyebilir.",
  },
  request: {
    title: "Kapasiteyi kaynağından doğrula.",
    detail: "Tedarikçiye ne kadar malzemeye ne zaman ihtiyacın olduğunu gönder. Miktarı ve sevk tarihini onayladığında B planını bu yanıtla yeniden hesapla.",
  },
};

export const steps = [
  { title: "İhtiyacını yaz", text: "Malzemeyi, miktarı ve teslim tarihini tek cümlede belirt." },
  { title: "Seçenekleri karşılaştır", text: "Teslim tarihine yetişme olasılığını, nakliyeyi ve olası duruş bedelini birlikte gör." },
  { title: "Tedarikçiye sor", text: "Talebini gönder. Yanıt gelince miktarı ve sevk tarihini kontrol et." },
];

export const audiences = {
  buyer: {
    title: "Riskli siparişten B planına.",
    points: [
      "OEM’e teslim tarihini riske atan parça siparişlerini bul.",
      "B planlarını karşılaştırırken hat duruşu maliyetini de hesaba kat.",
      "Kaplama ve ısıl işlem tedarikçilerinin IATF 16949 sertifikasını kontrol et.",
    ],
  },
  supplier: {
    title: "Neyi, ne zaman gönderebilirsin?",
    points: [
      "Gelen talepleri gör, miktarı ve sevk tarihini onayla.",
      "Haftalık kapasiteni güncelle.",
      "Puanını ve dayandığı teslimatları incele, hatalı kayda itiraz et.",
    ],
  },
};

export const trust = [
  { title: "Fiyat ve hacim gizli", text: "Alış fiyatlarını ve sipariş hacmini başka hiçbir firma göremez." },
  { title: "Ölçülen teslimatlar", text: "Puan yalnızca gerçekleşen teslimatlardan hesaplanır. Ağ puanı için en az üç farklı alıcıya teslimat gerekir." },
  { title: "Örnek veriyle demo", text: "Bu demo yalnızca uydurma veri içerir. Gerçek şirket verileri Türkiye’deki sunucularda saklanacak." },
  { title: "Hesabın kaynağı belli", text: "Yapay zekâ yalnızca cümleni okur ve sonucu açıklar. Sayıları ve sıralamayı teslimat verilerine dayanan hesaplama kuralları belirler." },
];
