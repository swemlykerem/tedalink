"use client";

import { Suspense, use } from "react";
import { Badge, Breadcrumbs, Card, InfoNote, PageHeader, Spinner } from "@/components/ui";
import { DeliveryTable } from "@/features/deliveries/DeliveryTable";
import { ApiContent } from "@/features/overview/ApiContent";
import { MonthlyChart } from "@/features/overview/MonthlyChart";
import { DisputeReview } from "@/features/suppliers/DisputeReview";
import { MaterialsTable } from "@/features/suppliers/MaterialsTable";
import { RelationBadge, ScoreCard } from "@/features/suppliers/Scores";
import { messages as m } from "@/features/suppliers/messages";
import type { SupplierDetailResponse } from "@/lib/api-types";
import { formatDate } from "@/lib/format";

function SupplierDetail({ supplier, relation, companyScore, networkScore, monthly, materials,
  recentDeliveries, disputes, reload }: SupplierDetailResponse & { reload: () => void }) {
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
        <div className="grid gap-5 lg:grid-cols-2">
          <Card title={m.productServices}>
            <h3 className="text-xs font-semibold tracking-[0.12em] text-muted uppercase">{m.capabilityTitle}</h3>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {(supplier.capabilities ?? []).map(capability => (
                <Badge key={capability}>{m.capabilities[capability] ?? capability}</Badge>
              ))}
              {!supplier.capabilities?.length && <p className="text-sm text-muted">{m.noMaterials}</p>}
            </div>
          </Card>
          <Card title={m.companyInfo}>
            <p className="text-sm text-muted">
              {[supplier.employeeRange, supplier.foundedYear && m.founded(supplier.foundedYear),
                supplier.companyType === "manufacturer" ? m.manufacturer
                  : supplier.companyType === "distributor" ? m.distributor : null]
                .filter(Boolean).join(" · ") || supplier.location.city}
            </p>
            <h3 className="mt-4 text-xs font-semibold tracking-[0.12em] text-muted uppercase">{m.certificates}</h3>
            <div className="mt-3 grid gap-2">
              {(supplier.certificates ?? []).map((certificate, index) => (
                <div key={`${certificate.kind}-${index}`} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{certificate.kind} · {formatDate(certificate.expiresOn)}</span>
                  <Badge variant={certificate.source === "verified" ? "good" : "warn"}>
                    {certificate.source === "verified" ? m.verified : m.declared}
                  </Badge>
                </div>
              ))}
              {!supplier.certificates?.length && <p className="text-sm text-muted">{m.noCertificates}</p>}
            </div>
          </Card>
        </div>
        <div className="grid gap-5 lg:grid-cols-2">
          <ScoreCard title={m.companyScore} score={companyScore} />
          <ScoreCard title={m.networkScore} score={networkScore} />
        </div>
        <Card title={m.monthly}><MonthlyChart months={monthly} showCounts /></Card>
        <Card title={m.materials} tone="plain"><MaterialsTable materials={materials} /></Card>
        <Card title={m.recent} tone="plain"><DeliveryTable rows={recentDeliveries} /></Card>
        <Card id="itirazlar" title={m.disputes}>
          <DisputeReview disputes={disputes} rows={recentDeliveries} reload={reload} />
        </Card>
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
