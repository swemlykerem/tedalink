"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Users } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Breadcrumbs, Button, buttonClass, Card, EmptyState, PageHeader } from "@/components/ui";
import { FilterChips } from "@/features/deliveries/FilterChips";
import { ApiContent } from "@/features/overview/ApiContent";
import { SupplierCard } from "@/features/suppliers/SupplierCard";
import { filterSuppliers, type SupplierFilter } from "@/features/suppliers/display";
import { filters, messages as m } from "@/features/suppliers/messages";
import type { SuppliersResponse } from "@/lib/api-types";

function SupplierList({ items }: SuppliersResponse) {
  const [filter, setFilter] = useState<SupplierFilter>("all");
  const rows = filterSuppliers(items, filter);
  return (
    <div className="space-y-5">
      <FilterChips label={m.relation} labels={filters} value={filter} onChange={setFilter} />
      {rows.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {rows.map((row) => <SupplierCard key={row.id} supplier={row} />)}
        </div>
      ) : (
        <Card tone="plain">
          <EmptyState
            icon={<Users size={32} />}
            title={items.length ? m.noMatch : m.empty}
            text={items.length ? m.suggestion : m.start}
            action={items.length ? (
              <Button variant="secondary" onClick={() => setFilter("all")}>{m.showAll}</Button>
            ) : <Link href="/malzemeler" className={buttonClass("secondary")}>{m.materials}</Link>}
          />
        </Card>
      )}
    </div>
  );
}

export default function SuppliersPage() {
  return (
    <SessionPage>
      <PageHeader
        title={m.title}
        trail={<Breadcrumbs items={[{ href: "/uretici", label: m.home }, { label: m.title }]} />}
        subtitle={m.note}
        actions={<Link href="/yardim#puan" className="text-sm underline underline-offset-4">{m.scoreHelp}</Link>}
      />
      <ApiContent<SuppliersResponse> path="/api/suppliers">
        {(data) => <SupplierList {...data} />}
      </ApiContent>
    </SessionPage>
  );
}
