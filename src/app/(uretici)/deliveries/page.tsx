"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Truck } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Breadcrumbs, Button, buttonClass, Card, EmptyState, Input, PageHeader, Spinner } from "@/components/ui";
import { TrackedDeliveryTable } from "@/features/deliveries/DeliveryTable";
import { FilterChips } from "@/features/deliveries/FilterChips";
import { filterFromStatus, selectDeliveries, type DeliveryFilter } from "@/features/deliveries/filters";
import { filters, messages as m } from "@/features/deliveries/messages";
import { useDeliveries } from "@/features/deliveries/Tracking";
import { RetryNote } from "@/features/overview/ApiContent";

function DeliveryList({ initial }: { initial: DeliveryFilter }) {
  const tracking = useDeliveries();
  const [filter, setFilter] = useState<DeliveryFilter>(initial);
  const [search, setSearch] = useState("");
  if (!tracking.data) return tracking.error ? <RetryNote error={tracking.error} retry={tracking.reload} /> : <Spinner />;
  const { rows } = tracking.data;
  const result = selectDeliveries(rows, filter, search);
  return (
    <div>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <FilterChips
          label={m.filter}
          labels={filters}
          counts={result.counts}
          value={filter}
          onChange={setFilter}
        />
        <Input
          type="search"
          className="sm:max-w-xs"
          placeholder={m.search}
          aria-label={m.search}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <Card tone="plain">
        <TrackedDeliveryTable rows={result.rows} tracking={tracking} emptyState={
          <EmptyState
            icon={<Truck size={32} />}
            title={rows.length ? m.noMatch : m.empty}
            text={rows.length ? m.suggestion : m.start}
            action={rows.length ? (
              <Button variant="secondary" onClick={() => { setSearch(""); setFilter("all"); }}>
                {m.clear}
              </Button>
            ) : <Link href="/malzemeler" className={buttonClass("secondary")}>{m.materials}</Link>}
          />
        } />
      </Card>
    </div>
  );
}

function DeliveriesFromUrl() {
  const initial = filterFromStatus(useSearchParams().get("durum"));
  return <DeliveryList key={initial} initial={initial} />;
}

export default function DeliveriesPage() {
  return (
    <SessionPage>
      <PageHeader
        title={m.title}
        trail={<Breadcrumbs items={[{ href: "/uretici", label: m.home }, { label: m.title }]} />}
      />
      <Suspense fallback={<Spinner />}>
        <DeliveriesFromUrl />
      </Suspense>
    </SessionPage>
  );
}
