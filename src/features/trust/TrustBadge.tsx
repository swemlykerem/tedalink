import { ShieldCheck } from "lucide-react";
import { Badge } from "@/components/ui";
import { trustBadge } from "@/domain/trust";
import type { IsoDate, SupplierCertificate } from "@/domain/types";
import { m } from "./messages";

export const tones = {
  verified: "good", expiring: "warn", expired: "bad", pending: "neutral", empty: "neutral",
} as const;

export function TrustBadge({ certificates, today }: { certificates: SupplierCertificate[]; today: IsoDate }) {
  const { status, count } = trustBadge(certificates, today);
  return (
    <Badge variant={tones[status]} title={m.trust}>
      {status === "verified" && <ShieldCheck size={14} aria-hidden />}
      {status === "verified" ? m.count(count) : m.badge[status]}
    </Badge>
  );
}
