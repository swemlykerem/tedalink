"use client";
// Browser-side calls to the app's own API. Owned by the lead; pages use these, never fetch().
import { useCallback, useEffect, useState } from "react";
import type { ApiError } from "./api-types";

export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export async function apiJson<T>(path: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch(path, {
    method: init?.method ?? (init?.body === undefined ? "GET" : "POST"),
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
    cache: "no-store",
  });
  if (response.status === 401 && path.startsWith("/api/") && typeof window !== "undefined") {
    const { pathname, search, hash } = window.location;
    if (pathname !== "/giris") {
      window.location.replace("/giris?sonra=" + encodeURIComponent(pathname + search + hash));
    }
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = (data as ApiError | null)?.error ?? "Beklenmeyen bir hata oluştu.";
    throw new ApiRequestError(message, response.status);
  }
  return data as T;
}

/** Loads a GET endpoint; `reload` fetches it again (e.g. after a change). */
export function useApi<T>(path: string | null): {
  data: T | null;
  error: string | null;
  loading: boolean;
  reload: () => void;
} {
  const [version, setVersion] = useState(0);
  const key = path === null ? null : `${path}#${version}`;
  // The key a result belongs to: loading is "no result for the current key yet".
  const [state, setState] = useState<{ key: string | null; data: T | null; error: string | null }>({
    key: null,
    data: null,
    error: null,
  });

  useEffect(() => {
    if (key === null || path === null) return;
    let cancelled = false;
    apiJson<T>(path)
      .then((result) => {
        if (!cancelled) setState({ key, data: result, error: null });
      })
      .catch((caught: unknown) => {
        const message = caught instanceof Error ? caught.message : "Beklenmeyen bir hata oluştu.";
        if (!cancelled) setState((previous) => ({ key, data: previous.data, error: message }));
      });
    return () => {
      cancelled = true;
    };
  }, [key, path]);

  const reload = useCallback(() => setVersion((v) => v + 1), []);
  return {
    data: state.data,
    error: state.key === key ? state.error : null,
    loading: key !== null && state.key !== key,
    reload,
  };
}
