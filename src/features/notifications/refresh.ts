// Existing forms refresh their own data locally. Observe completed same-origin API calls
// without replacing fetch or changing the shared API client and other lanes' forms.
export function affectsNotifications(url: string, location: Pick<Location, "origin" | "pathname">) {
  const { origin, pathname } = new URL(url);
  if (origin !== location.origin) return false;
  if (pathname === "/api/availability-requests") return location.pathname !== "/talepler";
  return /^\/api\/(availability-requests\/[^/]+\/respond|disputes(?:\/[^/]+)?|stock|capacity|production\/(plan|products)|import|reset|settings)$/.test(pathname);
}

export function watchNotifications(reload: () => void) {
  let timer: ReturnType<typeof setInterval> | undefined;
  function refresh() {
    if (document.visibilityState === "visible") reload();
  }
  function visibility() {
    clearInterval(timer);
    if (document.visibilityState !== "visible") return;
    refresh();
    timer = setInterval(refresh, 30_000);
  }
  const observer = typeof PerformanceObserver === "undefined" ? null : new PerformanceObserver(list => {
    if (list.getEntries().some(entry => affectsNotifications(entry.name, window.location))) refresh();
  });
  observer?.observe({ entryTypes: ["resource"] });
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  visibility();
  return () => {
    clearInterval(timer);
    observer?.disconnect();
    document.removeEventListener("visibilitychange", visibility);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("pageshow", refresh);
  };
}
