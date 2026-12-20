import type { ReactNode } from "react";
import { SessionShell } from "@/components/shell/SessionShell";

export default function BuyerLayout({ children }: { children: ReactNode }) {
  return <SessionShell area="buyer">{children}</SessionShell>;
}
