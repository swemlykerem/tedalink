import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import Page from "@/app/page";
import { computeSupplierScore } from "@/domain/scoring";
import type { Dataset } from "@/domain/types";
import { formatPercent, formatTry } from "@/lib/format";
import { LandingPage } from "./LandingPage";
import { departments, example } from "./messages";

afterEach(() => vi.unstubAllGlobals());

function render() {
  return renderToStaticMarkup(createElement(LandingPage));
}

describe("public landing page", () => {
  it("renders before sign-in without requesting an account or company", () => {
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

  it("draws every sector icon on the wall without image files", () => {
    const html = render();
    expect(html).not.toContain("<img");
    expect(departments).toHaveLength(8);
    for (const { label } of departments) {
      // Two rows, each repeated twice for the drift: four tiles per sector.
      const tile = new RegExp(`title="${label}" class="[^"]*"><svg aria-hidden="true" viewBox="0 0 48 48"`, "g");
      expect(html.match(tile)).toHaveLength(4);
    }
    expect(html).toContain('aria-label="Hareketi duraklat"');
  });

  it("describes storage in Turkey without promising local processing", () => {
    const html = render();
    expect(html).toContain("Verilerin Türkiye’de");
    expect(html).toContain("Şirket verilerin Türkiye’deki sunucularda saklanır.");
    expect(html).not.toContain("saklanır ve işlenir");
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
    expect(html).toContain(">0 TL<");
    expect(html).toContain("37.900 TL");
    expect(html).toContain("23 Ara 2026");
    expect(html).toContain("en az üç farklı alıcıya teslimat");
  });

  it("matches the example company's daily cost and delivery score in the seed", () => {
    const seed: Dataset = JSON.parse(readFileSync("data/dataset.json", "utf8"));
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
});
