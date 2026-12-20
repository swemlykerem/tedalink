"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Breadcrumbs, PageHeader, Spinner } from "@/components/ui";
import { Assistant } from "@/features/assistant/Assistant";
import { parsePrefill } from "@/features/assistant/helpers";
import { messages } from "@/features/assistant/messages";
import { home } from "@/features/store/messages";

function AssistantFromUrl() {
  const params = useSearchParams();
  return <Assistant key={params.toString()} prefill={parsePrefill(params)} />;
}

export default function AssistantPage() {
  return (
    <SessionPage>
      <PageHeader title={messages.title} subtitle={messages.subtitle}
        trail={<Breadcrumbs items={[home, { label: messages.title }]} />} />
      <Suspense fallback={<Spinner />}>
        <AssistantFromUrl />
      </Suspense>
    </SessionPage>
  );
}
