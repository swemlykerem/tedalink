import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { planDates } from "@/domain/production";
import type { Dataset } from "@/domain/types";
import { parsePrefill } from "@/features/assistant/helpers";
import { getProduction } from "@/server/queries";
import seed from "../../../data/dataset.json";
import { fillWeekdays, gridFor, parsePlan, quantity } from "./plan";
import { ProductionEditor } from "./ProductionEditor";
import { recipeIssue, recipesFor } from "./Recipes";

const initial = getProduction(seed as Dataset);
const dates = planDates(initial.today);
const render = (viewer: boolean, data = initial) =>
  renderToStaticMarkup(createElement(ProductionEditor, { initial: data, viewer }));

it("fills Monday through Friday without clearing existing weekend shifts", () => {
  const cells = gridFor(initial).get("p-ayak")!;
  expect(fillWeekdays(dates, cells, "15")).toEqual([
    "100", "15", "15", "15", "15", "15", "100", "100", "15", "15", "15", "15", "15", "100",
  ]);
  expect(cells).toEqual(Array(14).fill("100"));
});

it("accepts Turkish Excel numbers, tabs, semicolons and blank days, rejecting the whole invalid paste", () => {
  const { products } = initial;
  const row = [" MONTAJ AYAĞI ", "1.234,5", "", ...Array(12).fill("0")].join("\t");
  const second = ["Bağlantı plakası", ...Array(14).fill("2")].join(";");
  const grid = parsePlan(row + "\r\n" + second, products)!;
  expect(grid.get("p-ayak")!.map(quantity)).toEqual([1234.5, ...Array(13).fill(0)]);
  expect(grid.get("p-plaka")).toEqual(Array(14).fill("2"));
  for (const invalid of [row, second + ";2", second.replace(";2", ";-1"), "unknown;" + second,
    second.replace(";2", ";6,5,2"), "Bağlantı plakası;3;4"]) {
    expect(parsePlan(row + "\n" + invalid, products)).toBeNull();
  }
});

it("rejects repeated products, ingredients and missing or zero recipe quantities", () => {
  const rows = recipesFor(initial);
  expect(recipeIssue(rows)).toBe("");
  expect(recipeIssue([...rows, rows[0]])).toBeTruthy();
  const item = rows[0].materials[0];
  for (const materials of [[item, item], [{ ...item, amount: "0" }], [{ ...item, amount: "" }]]) {
    expect(recipeIssue([{ ...rows[0], materials }])).toBeTruthy();
  }
});

it("offers the actual shortage on the first uncovered date, and a read-only grid for viewers", () => {
  const html = render(false);
  expect(html).toContain("Pzt 21 Ara");
  expect(html).toContain("overflow-x-auto");
  expect(html).toContain("Hat durur: 21 Ara 2026");
  const link = html.match(/href="\/assistant\?(materialId=m-civata[^"]+)"/)![1].replaceAll("&amp;", "&");
  expect(parsePrefill(new URLSearchParams(link))).toMatchObject({
    materialId: "m-civata", qty: 6250, neededBy: "2026-12-21",
  });
  const viewer = render(true);
  expect(viewer).toContain("yalnızca görüntüleyebilirsin");
  expect(viewer).not.toMatch(/kaydet<|Hafta içini doldur|<textarea|Ürünü sil/);
  expect(viewer).toContain("<fieldset disabled");
});

it("projects the full shortage when only part of the saved plan remains in the new window", () => {
  const data = structuredClone(seed) as Dataset;
  data.today = "2027-01-02";
  data.stock = [{ materialId: "m-civata", dailyUseQty: 2, onHandQty: 1000, updatedAt: data.today }];
  const result = getProduction(data);
  expect(result.requirements.find(row => row.materialId === "m-civata")).toMatchObject({
    total: 7000, forecast: { stopDate: "2027-01-04", source: "plan" },
  });
  expect(render(false, result)).toContain("qty=6000&amp;neededBy=2027-01-04");
});

it("links missing stock without claiming a stop, shows sufficient cover and supports empty accounts", () => {
  const data = structuredClone(seed) as Dataset;
  data.stock = [{ materialId: "m-civata", dailyUseQty: 2, onHandQty: 7000, updatedAt: data.today }];
  const html = render(false, getProduction(data));
  expect(html).toContain('href="/stok"');
  expect(html).toContain("Stok 3 Oca 2027 tarihine kadar yetiyor");
  expect(html).not.toContain("B planı bul");
  expect(render(false, { ...initial, products: [], productMaterials: [], productionPlan: [], requirements: [] }))
    .toContain("Henüz üretim planı yok");
});
