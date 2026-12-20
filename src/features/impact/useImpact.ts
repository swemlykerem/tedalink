"use client";

import type { Impact } from "@/domain/impact";
import { useRequestRefresh } from "@/features/requests/useRequestRefresh";
import { useApi } from "@/lib/client";

export function useImpact() {
  const result = useApi<Impact>("/api/impact");
  useRequestRefresh(result.reload, !!result.data && !result.loading);
  return result;
}
