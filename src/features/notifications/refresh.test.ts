import { afterEach, expect, it, vi } from "vitest";
import { affectsNotifications, watchNotifications } from "./refresh";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const location = { origin: "https://example.test", pathname: "/tedarikci/talepler" };

it("checks immediately on return, on completed actions and every 30 seconds only while visible", () => {
  vi.useFakeTimers();
  const tab = Object.assign(new EventTarget(), { visibilityState: "hidden" });
  const events = Object.assign(new EventTarget(), { location });
  vi.stubGlobal("document", tab);
  vi.stubGlobal("window", events);
  const disconnect = vi.fn();
  let complete: (path: string) => void;
  vi.stubGlobal("PerformanceObserver", class {
    constructor(callback: (list: { getEntries: () => { name: string }[] }) => void) {
      complete = path => callback({ getEntries: () => [{ name: location.origin + path }] });
    }
    observe() {}
    disconnect = disconnect;
  });
  const reload = vi.fn();
  const stop = watchNotifications(reload);
  vi.advanceTimersByTime(60_000);
  expect(reload).not.toHaveBeenCalled();
  tab.visibilityState = "visible";
  tab.dispatchEvent(new Event("visibilitychange"));
  vi.advanceTimersByTime(29_999);
  expect(reload).toHaveBeenCalledTimes(1);
  vi.advanceTimersByTime(1);
  complete!("/api/notifications");
  complete!("/api/portal");
  expect(reload).toHaveBeenCalledTimes(2);
  complete!("/api/availability-requests/a/respond");
  complete!("/api/disputes/b");
  events.dispatchEvent(new Event("focus"));
  events.dispatchEvent(new Event("pageshow"));
  expect(reload).toHaveBeenCalledTimes(6);
  tab.visibilityState = "hidden";
  tab.dispatchEvent(new Event("visibilitychange"));
  complete!("/api/stock");
  vi.advanceTimersByTime(60_000);
  stop();
  expect(disconnect).toHaveBeenCalledOnce();
  tab.visibilityState = "visible";
  tab.dispatchEvent(new Event("visibilitychange"));
  events.dispatchEvent(new Event("focus"));
  expect(reload).toHaveBeenCalledTimes(6);
});

it("ignores external calls and the buyer's periodic request list reads", () => {
  expect(affectsNotifications("https://other.test/api/stock", location)).toBe(false);
  const url = location.origin + "/api/availability-requests";
  expect(affectsNotifications(url, { ...location, pathname: "/talepler" })).toBe(false);
  expect(affectsNotifications(url, { ...location, pathname: "/sepet" })).toBe(true);
});
