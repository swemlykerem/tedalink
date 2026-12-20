import { expect, it } from "vitest";
import raw from "../../data/dataset.json";
import { notificationEvents, relativeTime } from "./notifications";
import type { Dataset } from "./types";

const pending = {
  id: "pending", companyId: "c1", supplierId: "s-inegol-ambalaj", materialId: "m-koli",
  qty: 2000, neededBy: "2026-12-23", status: "pending", createdAt: raw.today,
} as const;
const seed = raw as Dataset;
const data: Dataset = { ...seed, availabilityRequests: [...seed.availabilityRequests, pending] };
const buyer = { companyId: "c1", supplierId: null };
const supplier = { companyId: null, supplierId: "s-inegol-ambalaj" };

it("derives only the recipient's events even from a mixed network snapshot", () => {
  const risks = data.orders.map(o => ({ orderId: o.id }));
  const events = notificationEvents(data, buyer, risks);
  const own = data.orders.filter(o => o.companyId === "c1");
  expect(events.filter(e => e.kind === "risk").map(e => e.recordId)).toEqual(
    own.filter(o => !data.deliveries.some(d => d.orderId === o.id && d.deliveryDate)).map(o => o.id));
  expect(events.filter(e => e.kind === "opened").map(e => e.recordId)).toEqual(
    data.disputes.filter(d => own.some(o => o.id === d.orderId)).map(d => d.id));
  expect(events.some(e => e.recordId === pending.id || e.recordId === "ar-3")).toBe(false);
  expect(notificationEvents(seed, supplier, risks)).toEqual([]);
  expect(notificationEvents(data, supplier, risks)).toMatchObject([{ kind: "request", recordId: pending.id }]);
  expect(notificationEvents(data, { ...supplier, companyId: "c1" }, risks)).toEqual([]);
  expect(notificationEvents(data, { ...buyer, companyId: "stranger" }, risks)).toEqual([]);
});

it("uses the confirmed quantity for partial answers and retains the original incoming request", () => {
  const snapshot: Dataset = { ...data, availabilityRequests: [
    { ...pending, status: "confirmed", confirmedQty: 500, respondedAt: data.today },
  ] };
  expect(notificationEvents(snapshot, buyer, [])).toContainEqual(expect.objectContaining({ kind: "partial", qty: 500 }));
  expect(notificationEvents(snapshot, supplier, [])).toMatchObject([{ kind: "request", qty: pending.qty }]);
});

it("keeps corrections and repeat stages distinct and private to the order's parties", () => {
  const order = data.orders.find(o => o.id === "po-65")!;
  const changes = (["received", "production", "received", "production", "delivered"] as const)
    .map((stage, sequence) => ({
      orderId: order.id, supplierId: order.supplierId, stage, sequence, at: data.today,
      note: sequence === 2 ? "Düzeltme" : undefined,
    }));
  changes.push({ ...changes[1], supplierId: "wrong" });
  const events = (recipient: Parameters<typeof notificationEvents>[1]) =>
    notificationEvents(data, recipient, [], changes).filter(e => e.recordId === order.id);
  expect(events(buyer)).toMatchObject([
    { kind: "stage", sequence: 1 }, { kind: "stage", sequence: 2, note: "Düzeltme" }, { kind: "stage", sequence: 3 },
  ]);
  expect(events(supplier)).toMatchObject([{ kind: "order", qty: order.qty }, { kind: "receipt" }]);
  expect(events({ ...buyer, companyId: "c2" })).toEqual([]);
  expect(events({ ...supplier, supplierId: "s-sakarya-karton" })).toEqual([]);
});

it("uses precise elapsed time when available and calendar days otherwise", () => {
  const today = "2026-12-20";
  expect(relativeTime(today, today, -10)).toBe("az önce");
  expect(relativeTime(today, today, 300_000)).toBe("5 dk önce");
  expect(relativeTime(today, today, 3_600_000)).toBe("1 sa önce");
  expect(relativeTime(today, today, 86_400_000)).toBe("dün");
  expect(relativeTime("2026-12-19", today)).toBe("dün");
  expect(relativeTime("2026-12-17", today)).toBe("3 gün önce");
});
