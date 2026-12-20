"use client";

import { LockKeyhole } from "lucide-react";
import Link from "next/link";
import { Badge, Card, ScoreBadge, Spinner } from "@/components/ui";
import type { Supplier } from "@/domain/types";
import { ApiContent, RetryNote } from "@/features/overview/ApiContent";
import { useMember } from "@/features/session/SessionProvider";
import { useSupplierArea } from "@/features/supplier-area/SupplierContext";
import { companyTypes } from "@/features/suppliers/messages";
import type { SettingsResponse } from "@/lib/api-types";
import { categoryLabels } from "@/lib/labels";

const m = {
  buyer: "Gönderdiğin taleplerde", supplier: "Mağaza kartın", score: "Ağ puanı",
  insufficient: "Puan için yeterli veri yok.", empty: "Henüz kategori yok.",
  private: "Diğer firmalarla paylaşılmayanlar", hidden: ["Fiyatların", "Alım ve satış hacmin", "Kimin kimden alım yaptığı"],
  error: "Mağaza kartın yüklenemedi.", city: "Şehir ekle",
};

export function StorePreview({ supplier, score }: { supplier: Supplier; score: number | null }) {
  return (
    <Card title={m.supplier}>
      <div className="flex flex-wrap items-start justify-between gap-5">
        <div className="space-y-2">
          <h3 className="text-lg font-semibold">{supplier.name}</h3>
          <p className="text-muted">
            {[supplier.location.city, supplier.companyType && companyTypes[supplier.companyType]].filter(Boolean).join(" · ")}
          </p>
          <div className="flex flex-wrap gap-2">
            {supplier.categories.map((category) => <Badge key={category}>{categoryLabels[category]}</Badge>)}
            {!supplier.categories.length && <p className="text-xs text-muted">{m.empty}</p>}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-xs text-muted">{m.score}</p>
          {score === null ? <p className="text-xs">{m.insufficient}</p> : <ScoreBadge score={score} />}
        </div>
      </div>
    </Card>
  );
}

function SupplierPreview() {
  const { portal, loading, error, reload } = useSupplierArea();
  if (loading) return <Spinner />;
  if (error || !portal) return <RetryNote error={m.error} retry={reload} />;
  return <StorePreview supplier={portal.supplier} score={portal.networkScore.score} />;
}

export function Visibility() {
  const { me: { organization } } = useMember();
  return (
    <>
      {organization.kind === "supplier" ? <SupplierPreview /> : (
        <ApiContent<SettingsResponse> path="/api/settings">
          {({ company }) => (
            <Card title={m.buyer}>
              <h3 className="text-lg font-semibold">{company.name}</h3>
              <p className="mt-1 text-muted">{company.location.city || <Link className="underline" href="/hesabim/sirket">{m.city}</Link>}</p>
            </Card>
          )}
        </ApiContent>
      )}
      <Card title={m.private} tone="muted">
        <ul className="space-y-3">
          {m.hidden.map((item) => <li key={item} className="flex items-center gap-3"><LockKeyhole aria-hidden size={15} />{item}</li>)}
        </ul>
      </Card>
    </>
  );
}
