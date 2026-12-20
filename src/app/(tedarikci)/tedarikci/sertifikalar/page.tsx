"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { PortalContent } from "@/features/portal/PortalContent";
import { useMember } from "@/features/session/SessionProvider";
import { SupplierTrust } from "@/features/trust/SupplierTrust";
import { m } from "@/features/trust/messages";

function Certificates() {
  const { me } = useMember();
  return (
    <PortalContent title={m.title}>
      {({ supplier, today }, { reload, loading }) => (
        <SupplierTrust supplier={supplier} today={today} reload={reload} loading={loading} editable={me.role !== "viewer"} />
      )}
    </PortalContent>
  );
}

export default function CertificatesPage() {
  return <SessionPage><Certificates /></SessionPage>;
}
