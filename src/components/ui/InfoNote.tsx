import { Info } from "lucide-react";
import type { ReactNode } from "react";

export function InfoNote({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border border-line bg-paper px-3 py-2.5 text-sm/5 text-ink">
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}
