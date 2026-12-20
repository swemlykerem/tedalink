"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { ApiContent } from "@/features/overview/ApiContent";
import { messages as m } from "@/features/production/messages";
import { ProductionEditor } from "@/features/production/ProductionEditor";
import { useMember } from "@/features/session/SessionProvider";
import type { ProductionResponse } from "@/lib/api-types";

export default function ProductionPage() {
  return <SessionPage><ProductionContent /></SessionPage>;
}

function ProductionContent() {
  const { me } = useMember();
  return (
    <>
      <PageHeader title={m.title} subtitle={m.subtitle}
        trail={<Breadcrumbs items={[{ href: "/uretici", label: m.home }, { label: m.title }]} />} />
      <ApiContent<ProductionResponse> path="/api/production">
        {data => <ProductionEditor initial={data} viewer={me.role === "viewer"} />}
      </ApiContent>
    </>
  );
}
