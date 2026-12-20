"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Breadcrumbs, PageHeader } from "@/components/ui";
import { ImportWizard } from "@/features/import/ImportWizard";
import { messages as m } from "@/features/import/messages";

export default function ImportPage() {
  return (
    <SessionPage>
      <PageHeader title={m.title} subtitle={m.subtitle}
        trail={<Breadcrumbs items={[{ href: "/uretici", label: m.home }, { label: m.title }]} />} />
      <ImportWizard />
    </SessionPage>
  );
}
