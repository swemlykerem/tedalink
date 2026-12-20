// The sidebar assistant without Claude (no key, no connection, spend cap reached): a few
// keyword-matched answers from the same lookups, so the demo never goes silent.
import type { Dataset } from "@/domain/types";
import { assistantName } from "@/features/assistant/messages";
import { messages as risk } from "@/features/risk/messages";
import type { ChatRole } from "@/lib/api-types";
import { lookupBuyerRequests, lookupMyPortal, lookupOverview, lookupPlanB, lookupSuppliers } from "./chat-tools";
import { normalizeTr, parseRequestByRules } from "./parse-fallback";
import { mentionedTroubleSupplier } from "../recommend";
import { formatDateTr, retiredPlanName } from "./text";

const has = (text: string, ...words: string[]) => words.some((word) => text.includes(word));
const numberTr = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
/** Turkish number, "?" when unknown: 1.500, 0,2. */
const n = (value: number | null | undefined) => (value === null || value === undefined ? "?" : numberTr.format(value));

const BUYER_HELP =
  "“Dikkat isteyen siparişlerim neler?” veya “Taleplerime cevap geldi mi?” diye sorabilirsin. " +
  "Ayrıntılar için [Yardım](/yardim) sayfasına bakabilirsin.";

const SCORE_HELP =
  "Puan 100 üzerinden ve yalnızca tamamlanan teslimatlardan hesaplanır: %40 zamanında teslim, %20 ortalama gecikme, " +
  "%20 miktar doğruluğu, %20 kalite kabulü. Ağ puanı için en az 3 farklı alıcının teslimatı gerekir.";

export async function chatByRules(
  data: Dataset,
  input: { role: ChatRole; supplierId: string; question: string },
): Promise<string> {
  const text = normalizeTr(input.question);
  return input.role === "supplier" ? supplierAnswer(data, input.supplierId, text) : buyerAnswer(data, input.question, text);
}

async function buyerAnswer(data: Dataset, question: string, text: string): Promise<string> {
  const parsed = parseRequestByRules(question, data.materials, data.today);
  const wantsPlanB = retiredPlanName.test(text) || has(text, "yetiştir", "alternatif", "kim gönder", "lazım", "gerek");
  if (wantsPlanB || (parsed.materialId && parsed.qty !== null)) {
    if (!parsed.materialId || parsed.qty === null || parsed.neededBy === null) {
      const missing = [
        !parsed.materialId && "malzemeyi",
        parsed.qty === null && "miktarı",
        parsed.neededBy === null && "tarihi",
      ].filter(Boolean);
      return `Alternatif bulabilmem için ${missing.join(", ")} yazar mısın? Örnek: “23 Aralık'a kadar 2.000 koli”. ` +
        `İstersen [${assistantName}](/assistant) sayfasından da arayabilirsin.`;
    }
    const excludeSupplierId = mentionedTroubleSupplier(data, question, parsed.materialId) ?? null;
    const plan = await lookupPlanB(data, {
      materialId: parsed.materialId, qty: parsed.qty, neededBy: parsed.neededBy, excludeSupplierId,
    });
    if (!("summary" in plan)) return `Bu ihtiyaç için öneri hesaplanamadı. [${assistantName}](/assistant) sayfasını dene.`;
    return `${plan.summary} [Tüm sonuçları gör](${plan.link})`;
  }

  if (has(text, "puan", "skor", "güven")) {
    const supplier = lookupSuppliers(data).find((s) =>
      text.includes(normalizeTr(s.name).split(" ")[0]) && normalizeTr(s.name).split(" ")[0].length >= 4,
    );
    if (!supplier) return SCORE_HELP + " [Tedarikçi puanlarını gör](/suppliers)";
    const score = supplier.companyScore ?? supplier.networkScore;
    if (!score || score.score === null) {
      return `${supplier.name} için gösterilecek bir puan yok; kayıt veya alıcı sayısı yetersiz. [Tedarikçiyi aç](${supplier.link})`;
    }
    return `${supplier.name} puanı ${score.score}/100 (${n(score.deliveries)} teslimat). ` +
      `Zamanında teslim %${n(score.onTimePct)}, ortalama gecikme ${n(score.avgLateDays)} gün, ` +
      `miktar doğruluğu %${n(score.quantityAccuracyPct)}, kalite kabulü %${n(score.qualityAcceptPct)}. ` +
      `[Ayrıntılar](${supplier.link})`;
  }

  if (has(text, "talep", "cevap", "yanıt")) {
    const requests = lookupBuyerRequests(data);
    if (requests.length === 0) return "Henüz gönderilmiş bir müsaitlik talebin yok. [Talep sepeti](/sepet)";
    const pending = requests.filter((r) => r.status === "pending").length;
    const confirmed = requests.filter((r) => r.status === "confirmed").length;
    const declined = requests.filter((r) => r.status === "declined").length;
    return `${requests.length} talebin var: ${confirmed} teyitli, ${pending} bekliyor, ${declined} reddedildi. ` +
      "[Taleplerim](/talepler)";
  }

  if (has(text, "gecik", "risk", "dikkat", "acil", "sipariş", "bugün", "durum")) {
    const overview = lookupOverview(data);
    if (overview.ordersNeedingAttention.length === 0) return "Şu an dikkat isteyen bir sipariş yok.";
    const lines = overview.ordersNeedingAttention.map(
      (o) => `- ${o.supplierName} · ${n(o.qty)} ${o.unit} ${o.material} · ${formatDateTr(o.promised)}. ${o.reason} [Alternatif bul](${o.planBLink})`,
    );
    return `${risk.headline(overview.attentionCount)}.\n${lines.join("\n")}`;
  }

  return `Merhaba! Siparişlerin, tedarikçilerin ve alternatifler hakkında soru sorabilirsin. ${BUYER_HELP}`;
}

function supplierAnswer(data: Dataset, supplierId: string, text: string): string {
  const portal = lookupMyPortal(data, supplierId);
  const link = (path: string, label: string) => `[${label}](${path}?supplierId=${encodeURIComponent(supplierId)})`;

  if (has(text, "puan", "skor")) {
    const score = portal.networkScore;
    if (!score || score.score === null) {
      return `Ağ puanın henüz gösterilmiyor: en az 3 farklı alıcının teslimatı gerekir. ${SCORE_HELP} ${link("/tedarikci/puan", "Puanım")}`;
    }
    return `Ağ puanın ${score.score}/100 (${n(score.deliveries)} teslimat). Zamanında teslim %${n(score.onTimePct)}, ` +
      `ortalama gecikme ${n(score.avgLateDays)} gün, miktar doğruluğu %${n(score.quantityAccuracyPct)}, ` +
      `kalite kabulü %${n(score.qualityAcceptPct)}. Yanlış bir kayıt görürsen itiraz edebilirsin. ${link("/tedarikci/puan", "Puanım")}`;
  }
  if (has(text, "itiraz")) {
    const open = portal.disputes.filter((d) => d.status === "open").length;
    return `${portal.disputes.length} itirazın var, ${open} tanesi açık. İtiraz açmak için puan sayfasında ilgili teslimatı seç. ` +
      link("/tedarikci/itirazlar", "İtirazlar");
  }
  if (has(text, "kapasite")) {
    return "Önümüzdeki dört hafta için her malzemede sevk edebileceğin miktarı kapasite sayfasından girebilirsin. " +
      link("/tedarikci/kapasite", "Kapasite");
  }
  if (has(text, "talep", "sipariş", "müsait")) {
    const pending = portal.requests.filter((r) => r.status === "pending");
    if (pending.length === 0) return `Bekleyen bir talep yok. ${link("/tedarikci/talepler", "Gelen talepler")}`;
    const first = pending[0];
    return `${pending.length} talep yanıt bekliyor. İlki: ${first.company}, ${n(first.qty)} ${first.unit} ${first.material}, ` +
      `${formatDateTr(first.neededBy)} için. ${link("/tedarikci/talepler", "Hemen yanıtla")}`;
  }
  return "Merhaba! Puanını, gelen talepleri, itirazlarını ve kapasite girişini sorabilirsin. Örnek: “Puanım neden bu?”, " +
    "“Bekleyen talep var mı?”.";
}
