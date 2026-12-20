"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useRequestRefresh } from "@/features/requests/useRequestRefresh";
import { useMember } from "@/features/session/SessionProvider";
import type { PortalResponse } from "@/lib/api-types";
import { useApi } from "@/lib/client";

// Kept for the old landing page until the landing lane replaces it.
export const DEFAULT_SUPPLIER = "s-inegol-ambalaj";

type SupplierArea = {
  supplierId: string;
  portal: PortalResponse | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
  link: (href: string) => string;
  choose: (supplierId: string) => void;
};

const Context = createContext<SupplierArea | null>(null);
export const link = (href: string) => href;

export function SupplierProvider({ children }: { children: ReactNode }) {
  const { me } = useMember();
  const supplierId = me.organization.supplierId ?? "";
  const { data, loading, error, reload } = useApi<PortalResponse>(supplierId ? "/api/portal" : null);
  const portal = supplierId && data?.supplier?.id === supplierId ? data : null;
  useRequestRefresh(reload, !!portal && !loading);
  // Compatibility only. Changing the supplier requires signing into another account.
  const choose = () => {};
  return (
    <Context value={{ supplierId, portal, loading, error, reload, link, choose }}>
      {children}
    </Context>
  );
}

export function useSupplierArea(): SupplierArea {
  const area = useContext(Context);
  if (!area) throw new Error("useSupplierArea needs a SupplierProvider");
  return area;
}
