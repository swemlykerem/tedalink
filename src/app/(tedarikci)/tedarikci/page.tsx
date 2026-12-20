"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { PortalContent } from "@/features/portal/PortalContent";
import { SupplierHome } from "@/features/supplier-home/SupplierHome";

export default function SupplierHomePage() {
  return (
    <SessionPage>
      <PortalContent>
        {(portal, { link }) => <SupplierHome portal={portal} link={link} />}
      </PortalContent>
    </SessionPage>
  );
}
