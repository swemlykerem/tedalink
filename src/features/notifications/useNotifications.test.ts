import { afterEach, expect, it, vi } from "vitest";
import { apiJson } from "@/lib/client";
import type { NotificationFeed } from "./messages";
import { subscribe } from "./useNotifications";

vi.mock("@/lib/client", () => ({ apiJson: vi.fn() }));
vi.mock("./refresh", () => ({ watchNotifications: () => () => {} }));

const feed: NotificationFeed = {
  userId: "a", organizationId: "one", items: [{
    id: "request:r", kind: "request", href: "/tedarikci/talepler?bildirim=r",
    text: "Yeni talep", time: "az önce", historical: false,
  }],
};

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

it("discards late results, clears the badge on an account change and stops on unmount", async () => {
  vi.stubGlobal("window", new EventTarget());
  const update = vi.fn();
  const subscription = subscribe("a", "one", update);
  const api = vi.mocked(apiJson);
  const delayed = Promise.withResolvers<NotificationFeed>();
  api.mockReturnValueOnce(delayed.promise).mockResolvedValueOnce(feed);
  const old = subscription.reload();
  await subscription.reload();
  expect(api).toHaveBeenCalledWith("/api/notifications");
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ items: [expect.objectContaining({ unread: true })] }));
  subscription.mark(["request:r"]);
  expect(update.mock.lastCall?.[0].items[0].unread).toBe(false);
  delayed.resolve({ ...feed, items: [] });
  await old;
  expect(update).toHaveBeenCalledTimes(2);
  for (const change of [{ userId: "b" }, { organizationId: "two" }]) {
    api.mockResolvedValueOnce({ ...feed, ...change });
    await subscription.reload();
    expect(update).toHaveBeenLastCalledWith({ items: null, failed: true });
  }
  api.mockResolvedValueOnce(feed);
  const pending = subscription.reload();
  subscription.dispose();
  await pending;
  expect(update).toHaveBeenCalledTimes(4);
});
