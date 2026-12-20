import { afterEach, expect, it, vi } from "vitest";
import { observeEntrances } from "./Entrance";

afterEach(() => vi.unstubAllGlobals());

it("leaves content visible without an observer or with reduced motion", () => {
  const main = { querySelectorAll: vi.fn() };
  vi.stubGlobal("window", {});
  expect(observeEntrances(main as unknown as HTMLElement)).toBeUndefined();
  vi.stubGlobal("window", {
    IntersectionObserver: vi.fn(),
    matchMedia: () => ({ matches: true }),
  });
  expect(observeEntrances(main as unknown as HTMLElement)).toBeUndefined();
  expect(main.querySelectorAll).not.toHaveBeenCalled();
});

it("animates a section below the fold on first entry and disconnects on unmount", () => {
  const visible = { getBoundingClientRect: () => ({ top: 30 }) };
  const later = { getBoundingClientRect: () => ({ top: 900 }), classList: { add: vi.fn() } };
  const main = { querySelectorAll: () => [visible, later] };
  const observe = vi.fn();
  const unobserve = vi.fn();
  const disconnect = vi.fn();
  let notify: IntersectionObserverCallback;
  class Observer {
    constructor(callback: IntersectionObserverCallback) { notify = callback; }
    observe = observe;
    unobserve = unobserve;
    disconnect = disconnect;
  }
  vi.stubGlobal("IntersectionObserver", Observer);
  vi.stubGlobal("window", {
    innerHeight: 800,
    IntersectionObserver: Observer,
    matchMedia: () => ({ matches: false }),
  });
  const cleanup = observeEntrances(main as unknown as HTMLElement);
  expect(observe).toHaveBeenCalledExactlyOnceWith(later);
  const intersect = (isIntersecting: boolean) => notify(
    [{ isIntersecting, target: later } as unknown as IntersectionObserverEntry],
    {} as IntersectionObserver,
  );
  intersect(false);
  expect(later.classList.add).not.toHaveBeenCalled();
  intersect(true);
  expect(later.classList.add).toHaveBeenCalledWith("landing-enter");
  expect(unobserve).toHaveBeenCalledWith(later);
  cleanup?.();
  expect(disconnect).toHaveBeenCalledOnce();
});
