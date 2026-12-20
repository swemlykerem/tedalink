import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { Dataset } from "@/domain/types";
import { RiskCentre } from "@/features/risk/RiskCentre";
import { getDeliveries, getOverview } from "@/server/queries";
import seed from "../../../data/dataset.json";
import { DeliveryTable } from "./DeliveryTable";
import { selectDeliveries } from "./filters";
import { OrderDetail } from "./OrderDetail";
import { stageTime, timeline, type TrackedOrder } from "./stages";
import { Timeline } from "./Tracking";

const data = seed as Dataset;
const { rows } = getDeliveries(data);
const row = rows.find(r => r.orderId === "po-361")!;
const order: TrackedOrder = { ...row, isSample: false, history: data.orderStages!.filter(e => e.orderId === row.orderId) };
const sample = data.sampleOrders![0];
const sampleOrder: TrackedOrder = {
  ...rows.find(r => r.supplierId === sample.supplierId)!, ...sample, orderId: sample.id, isSample: true,
  dispatchDate: null, deliveryDate: null, history: data.orderStages!.filter(e => e.orderId === sample.id),
};
vi.mock("@/features/session/SessionProvider", () => ({ useMember: () => ({ me: { role: "member" } }) }));
vi.mock("@/lib/client", () => ({ useApi: () => ({ data: { orders: [order, sampleOrder] }, reload: vi.fn() }) }));
const search = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => search }));

it("opens the linked order detail only when the order is in the buyer's list", ({ onTestFinished }) => {
  onTestFinished(() => search.delete("siparis"));
  search.set("siparis", order.orderId);
  const detail = renderToStaticMarkup(createElement(DeliveryTable, { rows: [row] }));
  expect(detail).toContain("<dialog");
  expect(detail).toContain("Teslim alındı");
  search.set("siparis", "other-order");
  expect(renderToStaticMarkup(createElement(DeliveryTable, { rows: [row] }))).not.toContain("<dialog");
});

it("shows the sample alongside its supplier and hides it for unrelated searches", () => {
  const table = (query: string) => renderToStaticMarkup(createElement(DeliveryTable, {
    rows: selectDeliveries(rows, "all", query).rows,
  }));
  expect(table("")).toContain(sample.id);
  expect(table("İnegöl")).toContain("Numune siparişi");
  expect(table("Yivkent")).not.toContain(sample.id);
});

it("shows the Istanbul day and time, but no invented time on a historical receipt", () => {
  expect(stageTime("2026-12-20T11:10:00.000Z")).toBe("20 Ara 2026 14:10");
  expect(stageTime("2026-12-19T21:05:00.000Z", true)).toBe("20 Ara 00:05");
  expect(stageTime("2026-12-20")).toBe("20 Ara 2026");
  const history = timeline({ ...row, deliveryDate: "2026-12-21" });
  expect(history.map(h => h.stage)).toEqual(["received", "dispatched", "delivered"]);
  expect(timeline({ ...row, deliveryDate: "2026-12-21" }, history)).toEqual(history);
  const receipt = { ...history[2], at: "2026-12-21T07:15:00Z", note: "Teslim aldım." };
  expect(timeline({ ...row, deliveryDate: "2026-12-21" }, [receipt])).toEqual([...history.slice(0, 2), receipt]);
});

it("renders the same latest step on the buyer table and risk, keeping notes in the detail", () => {
  const table = renderToStaticMarkup(createElement(DeliveryTable, { rows: [row] }));
  const risk = renderToStaticMarkup(createElement(RiskCentre, getOverview(data)));
  for (const html of [table, risk]) {
    expect(html).toContain("Yolda");
    expect(html).toContain("20 Ara 07:40");
    expect(html).not.toContain("Plaka");
  }
  expect(table).toContain('aria-haspopup="dialog"');
  const detail = renderToStaticMarkup(createElement(OrderDetail, { order, onClose: vi.fn(), reload: vi.fn() }));
  for (const text of ["Sipariş alındı", "Üretimde", "Kalite kontrolde", "Paketlendi", "Yolda",
    "20 Ara 2026 07:40", "Plaka 16 ABC 123", "Teslim alındı", "Teslim alınan miktar",
    "Reddedilen miktar (isteğe bağlı)", `value="${row.qty}"`]) expect(detail).toContain(text);
});

it("keeps the original shipment note visible alongside the correction", () => {
  const html = renderToStaticMarkup(createElement(Timeline, { history: [
    ...order.history, { orderId: row.orderId, stage: "packed", at: "2026-12-20T06:20:00Z", note: "Araç değişti." },
  ] }));
  for (const text of ["Plaka 16 ABC 123", "Düzeltme", "Araç değişti."]) expect(html).toContain(text);
});
