import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { TrackedOrder } from "@/features/deliveries/stages";
import { OrderCard } from "./SupplierOrders";

const order: TrackedOrder = {
  orderId: "po-7", companyName: "Eksen", supplierName: "Kule", supplierId: "s1", isSample: false,
  materialName: "Koli", qty: 20, unit: "adet", orderDate: "2026-12-19", promisedDeliveryDate: "2026-12-23",
  dispatchDate: null, deliveryDate: null,
  history: [{ stage: "received", at: "2026-12-19T10:00:00Z", orderId: "po-7", note: "Ölçüler geldi." }],
};

function render(current: TrackedOrder, readOnly = false) {
  return renderToStaticMarkup(createElement(OrderCard, { order: current, readOnly, reload: vi.fn() }));
}

it("offers one next step, a note and history, but no actions to viewers", () => {
  const html = render(order);
  expect(html).toContain("İlerle · Üretimde");
  expect(html).toContain("Not (isteğe bağlı)");
  expect(html).toContain("Ölçüler geldi.");
  expect(html).not.toContain("Önceki aşamaya dön");
  expect(render(order, true)).not.toContain("<button");
});

it("stops suppliers at dispatch and allows a correction", () => {
  const html = render({ ...order, dispatchDate: "2026-12-20", history: [
    ...order.history, { stage: "dispatched", orderId: order.orderId, at: "2026-12-20T04:40:00Z" },
  ] });
  expect(html).toContain("Önceki aşamaya dön");
  expect(html).toContain("Alıcı teslim aldığında");
  expect(html).not.toContain("Teslim alındı");
  expect(html).not.toContain("İlerle");
});
