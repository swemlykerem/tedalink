"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Disputes } from "@/features/portal/Disputes";
import { messages as m } from "@/features/portal/messages";
import { PortalContent } from "@/features/portal/PortalContent";

export default function DisputesPage() {
  return (
    <SessionPage>
      <PortalContent title={m.disputes}>
        {({ disputes }, { link }) => (
          <Disputes disputes={disputes} basisHref={link("/tedarikci/puan") + "#dayanak"} />
        )}
      </PortalContent>
    </SessionPage>
  );
}
