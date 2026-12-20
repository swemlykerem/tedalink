import { afterEach, expect, it, vi } from "vitest";
import { watchRequests } from "./useRequestRefresh";

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("refreshes visible requests on return and while waiting, then detaches on unmount", () => {
  vi.useFakeTimers();
  const tab = { visibilityState: "hidden" };
  const events = new EventTarget();
  vi.stubGlobal("document", tab);
  vi.stubGlobal("window", events);
  const reload = vi.fn();
  const stop = watchRequests(reload);
  vi.advanceTimersByTime(20000);
  expect(reload).not.toHaveBeenCalled();
  tab.visibilityState = "visible";
  events.dispatchEvent(new Event("focus"));
  events.dispatchEvent(new Event("pageshow"));
  vi.advanceTimersByTime(20000);
  expect(reload).toHaveBeenCalledTimes(3);
  stop();
  events.dispatchEvent(new Event("focus"));
  events.dispatchEvent(new Event("pageshow"));
  vi.advanceTimersByTime(20000);
  expect(reload).toHaveBeenCalledTimes(3);
});
