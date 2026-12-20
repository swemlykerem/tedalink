"use client";

import { Suspense, use } from "react";
import { SessionPage } from "@/components/shell/SessionShell";
import { Spinner } from "@/components/ui";
import { MaterialListing } from "@/features/store/MaterialListing";

type Props = { params: Promise<{ id: string }> };

function Material({ params }: Props) {
  const { id } = use(params);
  return <MaterialListing key={id} id={id} />;
}

export default function MaterialRoute({ params }: Props) {
  return (
    <SessionPage>
      <Suspense fallback={<Spinner />}><Material params={params} /></Suspense>
    </SessionPage>
  );
}
