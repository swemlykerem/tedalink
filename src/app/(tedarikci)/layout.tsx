import type { ReactNode } from "react";
import { SessionShell } from "@/components/shell/SessionShell";

export default function SupplierLayout({ children }: { children: ReactNode }) {
  return <SessionShell area="supplier">{children}</SessionShell>;
}
