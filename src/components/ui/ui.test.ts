import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { Badge, Button, DataTable, ScoreBadge, ScoreBar, type Column } from "./index";
import { sparkPath } from "./Stat";

describe("score displays", () => {
  it.each([
    [0, "bad"],
    [69, "bad"],
    [70, "warn"],
    [84, "warn"],
    [85, "good"],
    [100, "good"],
  ] as const)("uses the correct badge for %i", (score, variant) => {
    const html = renderToStaticMarkup(createElement(ScoreBadge, { score }));
    const badge = renderToStaticMarkup(
      createElement(Badge, { variant, className: "tabular-nums" }, String(score)),
    );
    expect(html).toBe(badge);
  });

  it("explains a hidden score without treating it as zero", () => {
    const html = renderToStaticMarkup(createElement(ScoreBadge, { score: null }));
    expect(html).toContain('title="Puan için yeterli veri yok"');
    expect(html).toContain(">—<");
  });

  it("keeps the normalized progress value and shows a Turkish percentage", () => {
    const html = renderToStaticMarkup(createElement(ScoreBar, { label: "Kalite", value: 0.94 }));
    expect(html).toContain('value="0.94"');
    expect(html).toContain(">%94<");
  });
});

describe("DataTable", () => {
  type Row = { qty: number; name: string | null };
  const columns: Column<Row>[] = [
    { key: "name", header: "Ürün" },
    { key: "qty", header: "Adet", align: "right" },
    { key: "extra", header: "Durum", render: (row) => row.qty ? "Var" : "Yok" },
  ];

  it("renders an empty message across all columns", () => {
    const html = renderToStaticMarkup(
      createElement(DataTable<Row>, { columns, rows: [], emptyText: "Ürün bulunamadı." }),
    );
    expect(html).toContain('colSpan="3"');
    expect(html).toContain("Ürün bulunamadı.");
  });

  it("preserves zero, marks missing values and passes rows to custom renderers", () => {
    const rows = [{ name: null, qty: 0 }];
    const html = renderToStaticMarkup(createElement(DataTable<Row>, { columns, rows }));
    expect(html).toContain(">—<");
    expect(html).toContain(">0<");
    expect(html).toContain(">Yok<");
  });
});

it("disables a loading button while keeping its label", () => {
  const html = renderToStaticMarkup(createElement(Button, { loading: true }, "Kaydet"));
  expect(html).toContain("disabled");
  expect(html).toContain('aria-busy="true"');
  expect(html).toContain("Yükleniyor");
  expect(html).toContain("Kaydet");
});

describe("sparkPath", () => {
  it("builds a curve and area through two points", () => {
    const path = sparkPath([0, 1]);
    expect(path?.line).toContain("M 0.0,26.0 C");
    expect(path?.area).toContain("L 0.0,28 Z");
    expect(path?.last).toEqual({ x: 100, y: 2 });
  });

  it("skips null values and needs two known values", () => {
    expect(sparkPath([0.5, null, 1])?.last.x).toBe(100);
    expect(sparkPath([null, 0.9])).toBeNull();
  });

  it("handles a flat series and keeps all curve points within the view box", () => {
    expect(sparkPath([4, 4])?.last.y).toBe(26);
    const path = sparkPath([0, 10, 4, 8]);
    expect(path).not.toBeNull();
    const coords = [...path!.line.matchAll(/([\d.]+),([\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    expect(coords.every(([x, y]) => x >= 0 && x <= 100 && y >= 0 && y <= 28)).toBe(true);
  });
});
