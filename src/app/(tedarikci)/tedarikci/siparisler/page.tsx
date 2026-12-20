"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { stageCopy } from "@/features/deliveries/messages";
import { PortalContent } from "@/features/portal/PortalContent";
import { SupplierOrders } from "@/features/supplier-orders/SupplierOrders";

export default function SupplierOrdersPage() {
  return (
    <SessionPage>
      <PortalContent title={stageCopy.title}>
        {() => <SupplierOrders />}
      </PortalContent>
    </SessionPage>
  );
}
