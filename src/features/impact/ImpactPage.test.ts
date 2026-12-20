import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import Page from "@/app/(uretici)/kazanim/page";
import { calculateImpact, type Impact } from "@/domain/impact";
import { useApi } from "@/lib/client";

vi.mock("@/lib/client", () => ({ useApi: vi.fn() }));

const empty = calculateImpact("2026-12-20", [], []);

function render(data: Impact | null, error: string | null = null) {
  vi.mocked(useApi).mockReturnValue({ data, loading: !data && !error, error, reload: vi.fn() });
  return renderToStaticMarkup(createElement(Page));
}

it("renders the quarter, formatted metrics, accessible monthly totals and a link to the exact request", () => {
  const html = render({
    ...empty, avoidedTry: 1440000, sent: 3, confirmed: 2, medianReplyHours: 5.5,
    onTimeRate: 0.8, previousOnTimeRate: 0.75, corrected: 1,
    monthly: empty.monthly.map(point => point.month === "2026-12" ? { ...point, avoidedTry: 1440000 } : point),
    recent: [{
      id: "abc", date: "2026-12-20", createdAt: "2026-12-19", neededBy: "2026-12-23", dispatch: "2026-12-21",
      materialName: "Oluklu koli", supplierName: "İnegöl Ambalaj", qty: 2500, confirmedQty: 2000, unit: "koli",
      partial: true, avoidedTry: 1440000, riskCostTry: 1500000, planCostTry: 60000,
    }],
  });
  expect(useApi).toHaveBeenCalledWith("/api/impact");
  for (const text of [
    "Bu çeyrekte önlenen tahmini duruş:", "1.440.000 TL", "Nasıl hesaplandı?", "3 / 2", "5,5 saat",
    "%80", "Önceki çeyrekte %75", "Düzeltilen teslimatlar", "Ara 2026 · 1.440.000 TL", "Tem 2026 · 0 TL",
    "Son alternatif siparişlerin", "20 Ara 2026", "Oluklu koli", "İnegöl Ambalaj", "2.000 koli", "Kısmi onay",
    'href="#talep-abc"', 'id="talep-abc"', "21 Ara 2026", "1.500.000 TL", "60.000 TL",
  ]) expect(html).toContain(text);
});

it("offers a next step with no plans, and handles loading, retry and stale data during errors", () => {
  const html = render(empty);
  expect(html).toContain("Henüz alternatif siparişin yok");
  expect(html).toContain('href="/assistant"');
  expect(html).not.toContain("%0");
  expect(render(null)).toContain("Yükleniyor");
  expect(render(null, "Failed to fetch")).toContain("Tekrar dene");
  const stale = render({ ...empty, avoidedTry: 100000 }, "Failed to fetch");
  expect(stale).toContain("Sunucuya ulaşılamadı.");
  expect(stale).toContain("100.000 TL");
});
