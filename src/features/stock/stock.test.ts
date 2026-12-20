import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { StockRow } from "@/lib/api-types";
import { StockEditor } from "./StockEditor";
import { draftFor, evaluate, parsePaste } from "./stock";

const today = "2026-12-20";
const row: StockRow = {
  materialId: "m-koli", name: "İnce Koli", unit: "koli", onHandQty: null, dailyUseQty: null,
  updatedAt: null, coverDays: null, stockOutDate: null, nextArrival: "2026-12-23",
};

it("uses planned days for live edits and preserves the daily fallback even after paste", () => {
  const planned = { ...row, use: { daily: [0, 5, 10], total: 15, average: 5 } };
  const draft = { onHandQty: "5", dailyUseQty: "99" };
  expect(evaluate(planned, draft, today)).toMatchObject({
    coverDays: 2, source: "plan", stockOutDate: "2026-12-22", change: { onHandQty: 5, dailyUseQty: 0 },
  });
  expect(evaluate({ ...planned, dailyUseQty: 3 }, draft, today).change?.dailyUseQty).toBe(3);
  const html = renderToStaticMarkup(createElement(StockEditor, { viewer: false,
    initial: { today, rows: [], plannedOnly: [{ ...planned, onHandQty: 5, dailyUseQty: 0, updatedAt: today }] } }));
  expect(html).toContain("Üretim planına göre");
  expect(html).toContain("Üretim planından");
  expect(html).toContain('href="/uretim"');
  expect(html.match(/type="number"/g)).toHaveLength(1);
});

it("reads Turkish quantities, names and codes with either delimiter and marks unmatched rows", () => {
  const parsed = parsePaste(" ince  koli\t1.234,5\t2,25\r\nM-SAC;1.234;0\n\nYabancı;1;2",
    [row, { materialId: "m-sac", name: "Sac" }]);
  expect(parsed.map(p => p.change)).toEqual([
    { materialId: "m-koli", onHandQty: 1234.5, dailyUseQty: 2.25 },
    { materialId: "m-sac", onHandQty: 1234, dailyUseQty: 0 }, null,
  ]);
  expect(parsed[2].issue).toBe("unknown");
});

it("keeps bad cells, duplicate entries and ambiguous material names out of the update", () => {
  const parsed = parsePaste("m-koli;1;\nm-koli;-2;1\nm-koli;1.23,4;2\nm-koli;0;0\nm-koli;2;3\nİnce Koli;1;1",
    [row, { ...row, materialId: "other" }]);
  expect(parsed.map(p => p.issue)).toEqual(["invalid", "invalid", "invalid", null, "duplicate", "ambiguous"]);
  expect(parsed.filter(p => p.change)).toHaveLength(1);
});

it("only submits complete changed pairs and flags a strict stock-out before the next arrival", () => {
  expect(evaluate(row, draftFor(row), today)).toMatchObject({ invalid: false, change: null });
  expect(evaluate(row, { onHandQty: "0", dailyUseQty: "" }, today).invalid).toBe(true);
  const draft = { onHandQty: "5", dailyUseQty: "2" };
  expect(evaluate(row, draft, today)).toMatchObject({
    coverDays: 2, stockOutDate: "2026-12-22", short: true, change: { onHandQty: 5, dailyUseQty: 2 },
  });
  expect(evaluate(row, { ...draft, onHandQty: "6" }, today).short).toBe(false);
  expect(evaluate(row, { ...draft, dailyUseQty: "0" }, today)).toMatchObject({ coverDays: null, short: false });
  expect(evaluate(row, { ...draft, onHandQty: "1e40" }, today).invalid).toBe(true);
  expect(evaluate({ ...row, onHandQty: 5, dailyUseQty: 2, updatedAt: today }, draft, today).change).toBeNull();
});

it("renders a read-only viewer, an editable table and the empty import link", () => {
  const render = (viewer: boolean, rows: StockRow[]) =>
    renderToStaticMarkup(createElement(StockEditor, { viewer, initial: { today, rows } }));
  const viewer = render(true, [row]);
  expect(viewer).toContain("yalnızca görüntüleyebilirsin");
  expect(viewer).not.toMatch(/<input|<textarea|Kaydet/);
  expect(viewer).toContain(row.name);
  expect(viewer).not.toContain(row.materialId);
  expect(render(false, [row])).not.toContain(row.materialId);
  expect(render(false, [row])).toContain('type="number"');
  expect(render(false, [])).toContain('href="/ice-aktar"');
});
