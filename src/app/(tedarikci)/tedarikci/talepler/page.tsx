"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { messages as m } from "@/features/portal/messages";
import { PortalContent } from "@/features/portal/PortalContent";
import { Requests } from "@/features/portal/Requests";

export default function RequestsPage() {
  return (
    <SessionPage>
      <PortalContent title={m.requests}>
        {({ requests, today }, { reload, link }) => (
          <Requests requests={requests} today={today} reload={reload} scoreHref={link("/tedarikci/puan")} />
        )}
      </PortalContent>
    </SessionPage>
  );
}
