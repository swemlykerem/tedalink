import { afterEach, expect, it, vi } from "vitest";
import { inbox } from "./inbox";
import type { NotificationItem } from "./messages";

const request: NotificationItem = {
  id: "request:r", kind: "request", href: "/tedarikci/talepler?bildirim=r",
  text: "Yeni talep", time: "bugün", historical: false,
};
const risk: NotificationItem = { ...request, id: "risk:o", kind: "risk" };
afterEach(() => vi.unstubAllGlobals());

it("persists single and bulk reads independently per user and company without storing content", () => {
  const storage = new Map<string, string>();
  vi.stubGlobal("localStorage", { getItem: storage.get.bind(storage), setItem: storage.set.bind(storage) });
  const mine = inbox("a", "one");
  const list = [request, { ...request, id: "request:b" }, { ...request, id: "request:c", historical: true }];
  const count = (user: string, org: string) => inbox(user, org).items(list, 0).filter(i => i.unread).length;
  expect(count("a", "one")).toBe(2);
  mine.mark([request.id]);
  expect(count("a", "one")).toBe(1);
  mine.mark(list.map(i => i.id));
  expect(count("a", "one")).toBe(0);
  expect(count("b", "one")).toBe(2);
  expect(count("a", "two")).toBe(2);
  expect(storage.get(mine.key)).not.toContain(request.text);
});

it("keeps risk age stable while active and alerts again if a resolved risk returns", () => {
  vi.stubGlobal("localStorage", { getItem() { throw new Error(); }, setItem() { throw new Error(); } });
  const mine = inbox("a", "one");
  expect(mine.items([risk], 0)).toMatchObject([{ unread: true, time: "az önce" }]);
  mine.mark([risk.id]);
  expect(mine.items([risk], 300_000)).toMatchObject([{ unread: false, time: "5 dk önce" }]);
  mine.items([], 400_000);
  expect(mine.items([risk], 500_000)).toMatchObject([{ unread: true, time: "az önce" }]);
});
