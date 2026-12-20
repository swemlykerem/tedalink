"use client";

import { Suspense, use } from "react";
import { Badge, Breadcrumbs, Card, InfoNote, PageHeader, Spinner } from "@/components/ui";
import { DeliveryTable } from "@/features/deliveries/DeliveryTable";
import { ApiContent } from "@/features/overview/ApiContent";
import { MonthlyChart } from "@/features/overview/MonthlyChart";
import { DisputeReview } from "@/features/suppliers/DisputeReview";
import { MaterialsTable } from "@/features/suppliers/MaterialsTable";
import { RelationBadge, ScoreCard } from "@/features/suppliers/Scores";
import { companyTypes, messages as m } from "@/features/suppliers/messages";
import type { SupplierDetailResponse } from "@/lib/api-types";
import { BuyerDate, BuyerTrust } from "./BuyerTrust";

export function SupplierDetail({ supplier, relation, companyScore, networkScore, monthly, materials,
  recentDeliveries, disputes, reload, today }: SupplierDetailResponse & { reload: () => void; today?: string }) {
  return (
    <>
      <PageHeader
        trail={<Breadcrumbs items={[
          { href: "/uretici", label: m.home },
          { href: "/suppliers", label: m.title },
          { label: supplier.name },
        ]} />}
        title={supplier.name}
        subtitle={supplier.location.city}
        actions={
          <div className="flex flex-wrap gap-2">
            <RelationBadge relation={relation} />
            <Badge variant={supplier.portalStatus === "joined" ? "good" : "warn"}>
              {supplier.portalStatus === "joined" ? m.joined : m.notJoined}
            </Badge>
          </div>
        }
      />
      <div className="space-y-6">
        {supplier.isSoleProprietorship && <InfoNote>{m.privacy}</InfoNote>}
        <div className={supplier.capabilities?.length ? "grid gap-5 lg:grid-cols-2" : undefined}>
          {!!supplier.capabilities?.length && (
            <Card title={materials.length ? m.productServices : m.capabilityTitle}>
              <div className="flex flex-wrap gap-1.5">
                {supplier.capabilities.map(capability => (
                  <Badge key={capability}>{m.capabilities[capability] ?? capability}</Badge>
                ))}
              </div>
            </Card>
          )}
          <Card title={m.companyInfo}>
            <p className="text-sm text-muted">
              {[supplier.employeeRange, supplier.foundedYear && m.founded(supplier.foundedYear),
                supplier.companyType && companyTypes[supplier.companyType]]
                .filter(Boolean).join(" · ") || supplier.location.city}
            </p>
          </Card>
        </div>
        <BuyerDate today={today}>
          {date => <BuyerTrust supplier={supplier} companyScore={companyScore} networkScore={networkScore}
            disputes={disputes} today={date} />}
        </BuyerDate>
        <div id="puanlar" className="grid scroll-mt-24 gap-5 lg:grid-cols-2">
          <ScoreCard title={m.companyScore} score={companyScore} />
          <ScoreCard title={m.networkScore} score={networkScore} />
        </div>
        <Card id="itirazlar" title={m.disputes}>
          <DisputeReview disputes={disputes} reload={reload} />
        </Card>
        <Card title={m.monthly}><MonthlyChart months={monthly} showCounts /></Card>
        <Card title={m.materials} tone="plain"><MaterialsTable materials={materials} /></Card>
        <Card title={m.recent} tone="plain"><DeliveryTable rows={recentDeliveries} /></Card>
      </div>
    </>
  );
}

type PageProps = { params: Promise<{ id: string }> };

function SupplierRequest({ params }: PageProps) {
  const { id } = use(params);
  return (
    <ApiContent<SupplierDetailResponse> path={`/api/suppliers/${encodeURIComponent(id)}`}>
      {(data, reload) => <SupplierDetail {...data} reload={reload} />}
    </ApiContent>
  );
}

export default function SupplierDetailPage({ params }: PageProps) {
  return (
    <Suspense fallback={<Spinner />}>
      <SupplierRequest params={params} />
    </Suspense>
  );
}
