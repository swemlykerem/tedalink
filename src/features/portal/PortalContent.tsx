"use client";

import type { ReactNode } from "react";
import { Breadcrumbs, PageHeader, Spinner } from "@/components/ui";
import { RetryNote } from "@/features/overview/ApiContent";
import { useSupplierArea } from "@/features/supplier-area/SupplierContext";
import type { PortalResponse } from "@/lib/api-types";
import { messages as m } from "./messages";

type PortalContentProps = {
  title?: string;
  children: (portal: PortalResponse, area: ReturnType<typeof useSupplierArea>) => ReactNode;
};

export function PortalContent({ title, children }: PortalContentProps) {
  const area = useSupplierArea();
  const { portal, loading, error, reload, link, supplierId } = area;
  return (
    <div key={supplierId}>
      {title && (
        <PageHeader title={title} trail={
          <Breadcrumbs items={[{ label: m.home, href: link("/tedarikci") }, { label: title }]} />
        } />
      )}
      {loading && !portal && <div className="grid place-items-center py-16"><Spinner /></div>}
      {(error || (!loading && !portal)) && (
        <div className="mb-5"><RetryNote error={error ?? m.loadError} retry={reload} /></div>
      )}
      {/* Keep form drafts and submission results mounted during a same-account refresh. */}
      {portal && children(portal, area)}
    </div>
  );
}
