"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { ApiContent } from "@/features/overview/ApiContent";
import { useMember } from "@/features/session/SessionProvider";
import { StockEditor } from "@/features/stock/StockEditor";
import { messages as m } from "@/features/stock/messages";
import type { StockResponse } from "@/lib/api-types";

export default function StockPage() {
  return <SessionPage><StockContent /></SessionPage>;
}

function StockContent() {
  const { me } = useMember();
  return (
    <>
      <PageHeader title={m.title} subtitle={m.subtitle}
        trail={<Breadcrumbs items={[{ href: "/uretici", label: m.home }, { label: m.title }]} />} />
      <ApiContent<StockResponse> path="/api/stock">
        {data => <StockEditor initial={data} viewer={me.role === "viewer"} />}
      </ApiContent>
    </>
  );
}
