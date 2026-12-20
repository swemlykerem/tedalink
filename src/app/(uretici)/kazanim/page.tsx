"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { ImpactPage } from "@/features/impact/ImpactPage";

export default function Page() {
  return <SessionPage><ImpactPage /></SessionPage>;
}
