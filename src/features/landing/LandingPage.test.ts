import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import Page from "@/app/page";
import { leadTimeConfig } from "@/domain/config";
import { addDays } from "@/domain/dates";
import { computeSupplierScore } from "@/domain/scoring";
import type { Dataset } from "@/domain/types";
import { savingTry } from "@/features/assistant/helpers";
import { formatDate, formatPercent, formatTry } from "@/lib/format";
import { buildRecommendation } from "@/server/recommend";
import raw from "../../../data/dataset.json";
import { LandingPage } from "./LandingPage";
import { departments, example } from "./messages";
import { TileWall } from "./TileWall";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

function render() {
  return renderToStaticMarkup(createElement(LandingPage));
}

describe("public landing page", () => {
  it("renders before sign-in without requesting an account or company", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SIGNUP_ENABLED", "true");
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const html = renderToStaticMarkup(createElement(Page));
    expect(fetch).not.toHaveBeenCalled();
    expect(html).toContain("Hat durmasın.");
    expect(html.match(/href="\/giris"/g)).toHaveLength(3);
    expect(html.match(/href="\/kayit"/g)).toHaveLength(3);
    expect(html).toContain("<footer");
    for (const id of ["main", "nasil-calisir", "ureticiler", "tedarikciler", "guven"]) {
      expect(html).toContain(`href="#${id}"`);
      expect(html).toContain(`id="${id}"`);
    }
  });

  it("speaks to mid-sized manufacturers across sectors", () => {
    const html = render();
    expect(html).toContain("Orta ölçekli üreticiler için tedarik riski yönetimi.");
    const buyer = html.split('id="ureticiler"')[1].split("</section>")[0];
    for (const phrase of ["Müşterine teslim tarihi", "hat duruşu", "Fason ve kritik tedarikçilerin sertifikalarını"]) {
      expect(buyer).toContain(phrase);
    }
  });

  it("draws every sector icon on the wall without image files, starting with automotive", () => {
    const html = renderToStaticMarkup(createElement(TileWall));
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("<img");
    expect(html.match(/title="([^"]+)"/)?.[1]).toBe("Otomotiv");
    expect(departments).toHaveLength(8);
    for (const { label } of departments) {
      // Two rows, each repeated twice for the drift: four tiles per sector.
      const tile = new RegExp(`title="${label}" class="[^"]*"><svg aria-hidden="true" viewBox="0 0 48 48"`, "g");
      expect(html.match(tile)).toHaveLength(4);
    }
    expect(html).not.toMatch(/Hareketi duraklat|Hareketi sürdür|data-paused/);
  });

  it("offers example accounts in all three places when production sign-up is closed", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SIGNUP_ENABLED", undefined);
    const html = render();
    expect(html.match(/href="\/giris#ornek"/g)).toHaveLength(3);
    expect(html.match(/Örnek hesapla dene/g)).toHaveLength(3);
    expect(html).toContain("Örnek bir hesap seç");
    expect(html).not.toMatch(/\/kayit|Hesap oluştur|firmanı eklemek|e-posta adresini doğrula/);
  });

  it("distinguishes invented demo data from planned customer storage", () => {
    const html = render();
    expect(html).toContain("Örnek veriyle demo");
    expect(html).toContain("Bu demo yalnızca uydurma veri içerir. Gerçek şirket verileri Türkiye’deki sunucularda saklanacak.");
    expect(html).not.toContain("Verilerin Türkiye’de");
  });

  it("gives each highlight a labelled dialog with a native close action", () => {
    const html = render();
    const dialogs = [...html.matchAll(/<dialog aria-labelledby="([^"]+)" aria-describedby="([^"]+)".*?>(.*?)<\/dialog>/g)];
    expect(dialogs).toHaveLength(5);
    expect(html.match(/aria-haspopup="dialog"/g)).toHaveLength(dialogs.length);
    expect(new Set(dialogs.map((match) => match[1])).size).toBe(dialogs.length);
    for (const [, label, description, body] of dialogs) {
      expect(body).toContain(`id="${label}"`);
      expect(body).toContain(`id="${description}"`);
      expect(body).toContain('method="dialog"');
      expect(body).toContain('aria-label="Kapat"');
    }
  });

  it("labels the example and distinguishes downtime from the total order cost", () => {
    const html = render();
    expect(html).toContain("Örnek şirket: günlük duruş bedeli 240.000 TL");
    expect(html).toContain("1.440.000 TL");
    expect(html).toContain("Duruş ve ek nakliye");
    expect(html).toContain(">1.800 TL<");
    expect(html).toContain("Ek nakliye 1.800 TL tutuyor.");
    expect(html).toContain("38.200 TL");
    expect(html).toContain("22–23 Ara · %95 yetişme olasılığı");
    expect(html).toContain("Olası tasarruf 1.438.200 TL");
    expect(html).toContain("23 Ara 2026");
    expect(html).toContain("en az üç farklı alıcıya teslimat");
  });

  it("matches the example company's daily cost and delivery score in the seed", () => {
    const seed = raw as Dataset;
    const company = seed.companies.find((item) => item.id === seed.currentCompanyId)!;
    const supplier = seed.suppliers.find((item) => item.name === example.supplier)!;
    const score = computeSupplierScore({
      supplierId: supplier.id,
      scope: "company",
      companyId: company.id,
      orders: seed.orders,
      deliveries: seed.deliveries,
    });
    expect(example.daily).toContain(formatTry(company.downtimeCostPerDayTry));
    expect(example.score).toBe(score.score);
    expect(example.deliveries).toBe(`${score.deliveries} teslimat`);
    const { onTimeRate, quantityAccuracy, qualityAcceptRate } = score.breakdown!;
    expect(example.rates.map(({ value }) => formatPercent(value))).toEqual(
      [onTimeRate, quantityAccuracy, qualityAcceptRate].map(formatPercent),
    );
  });

  it("checks the box snapshot against Plan B and the route-based cost model", () => {
    const seed = raw as Dataset;
    const { candidates: [best], baseline } = buildRecommendation(seed, {
      materialId: "m-koli", qty: 2000, neededBy: "2026-12-23",
      excludeSupplierId: "s-marmara-koli", includeNetwork: true,
    });
    expect(example.supplier).toBe(best.supplierName);
    expect(example.waitCost).toBe(formatTry(baseline!.expectedDowntimeCostTry));
    expect(example.backupCost).toBe(formatTry(best.expectedDowntimeCostTry + best.freight.costTry));
    // The pre-maliyet checkout still uses distance alone. The public snapshot
    // targets the route-history model already on main.
    if ("minRouteDeliveries" in leadTimeConfig) {
      const { totalDaysP50, totalDaysP80 } = best.leadTime;
      const start = formatDate(addDays(seed.today, totalDaysP50)).split(" ")[0];
      const end = formatDate(addDays(seed.today, totalDaysP80)).slice(0, -5);
      expect(example.arrival).toBe(`${start}–${end} · ${formatPercent(best.onTimeProbability)} yetişme olasılığı`);
      expect(example.total).toBe(formatTry(best.expectedTotalCostTry!));
      expect(example.saving).toBe(formatTry(savingTry(
        baseline!.expectedDowntimeCostTry, best.expectedDowntimeCostTry, best.freight.costTry,
      )));
    }
  });
});
