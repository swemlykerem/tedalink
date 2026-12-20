"use client";

import { useEffect } from "react";

// Replies may arrive from a different device. Keep drafts mounted during reloads.
export function watchRequests(reload: () => void) {
  function refresh() {
    if (document.visibilityState === "visible") reload();
  }
  const timer = setInterval(refresh, 20000);
  window.addEventListener("focus", refresh);
  window.addEventListener("pageshow", refresh);
  return () => {
    clearInterval(timer);
    window.removeEventListener("focus", refresh);
    window.removeEventListener("pageshow", refresh);
  };
}

export function useRequestRefresh(reload: () => void, enabled: boolean) {
  useEffect(() => enabled ? watchRequests(reload) : undefined, [enabled, reload]);
}
