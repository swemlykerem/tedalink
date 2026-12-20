"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { Suspense } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Cog, Droplets, Flame, Nut, Package, SprayCan, type LucideIcon } from "lucide-react";
import { Badge, Breadcrumbs, buttonClass, Chip, EmptyState, PageHeader, Spinner } from "@/components/ui";
import type { Material, MaterialCategory } from "@/domain/types";
import { ApiContent } from "@/features/overview/ApiContent";
import { flagLabels, home, materials, messages as m, unitPrice } from "@/features/store/messages";
import type { MaterialsResponse, MaterialSummary } from "@/lib/api-types";
import { categoryLabels, categoryOrder } from "@/lib/labels";

const icons: Record<MaterialCategory, LucideIcon> = {
  packaging: Package, fasteners: Nut, consumables: Droplets,
  "spare-parts": Cog, coating: SprayCan, "heat-treatment": Flame,
};

// Seed materials with a photo in public/images/materials (credits in CREDITS.md there).
// Other materials, such as imported ones, keep the category icon.
const photos = new Set(["m-koli", "m-strec", "m-palet", "m-civata", "m-somun", "m-yag", "m-tel", "m-rulman", "m-kaplama", "m-isil"]);

function MaterialTile({ material, summary }: { material: Material; summary?: MaterialSummary }) {
  const Icon = icons[material.category];
  const { lastUnitPriceTry = null, suppliers = 0, ownSuppliers = 0, openOrders = 0 } = summary ?? {};
  return (
    <Link href={`/malzeme/${encodeURIComponent(material.id)}`}
      className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-line bg-white transition-colors hover:border-ink">
      <div className="relative grid h-28 place-items-center bg-paper sm:h-40">
        {photos.has(material.id) ? (
          <Image src={`/images/materials/${material.id}.jpg`} alt="" fill
            sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw" className="object-cover" />
        ) : (
          <Icon aria-hidden strokeWidth={1.2} className="size-12 sm:size-16" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-3 p-3 wrap-anywhere sm:p-5">
        <div>
          <p className="text-xs text-muted">{categoryLabels[material.category]}</p>
          <h2 className="mt-1 text-sm font-semibold sm:text-base">{material.name}</h2>
        </div>
        <p className="text-xs/5 text-muted">{m.supplierCount(suppliers, ownSuppliers)}</p>
        <div className="mt-auto flex flex-wrap gap-1.5 empty:hidden">
          {openOrders > 0 && <Badge variant="info">{m.openOrders(openOrders)}</Badge>}
          {material.requiresApproval && (
            <Badge variant="warn" className="whitespace-normal!">{flagLabels["needs-approval"]}</Badge>
          )}
        </div>
        <div className="border-t border-line pt-3 text-xs text-muted">
          {lastUnitPriceTry === null ? m.noPurchase : (
            <>{m.lastPrice} <span className="text-sm font-medium text-ink tabular-nums">{unitPrice(lastUnitPriceTry, material.unit)}</span></>
          )}
        </div>
      </div>
    </Link>
  );
}

function Catalog({ data }: { data: MaterialsResponse }) {
  const params = useSearchParams();
  const router = useRouter();
  const categories = categoryOrder.filter((category) => data.materials.some((item) => item.category === category));
  const current = categories.find((category) => category === params.get("kategori"));
  const summaries = new Map(data.summaries.map((summary) => [summary.materialId, summary]));

  function select(category?: MaterialCategory) {
    const next = new URLSearchParams(params);
    if (category) next.set("kategori", category);
    else next.delete("kategori");
    router.replace(next.size ? `${materials.href}?${next}` : materials.href, { scroll: false });
  }

  if (!data.materials.length) {
    return <EmptyState icon={<Package size={40} />} title={m.noMaterials} text={m.noMaterialsText}
      action={<Link href={home.href} className={buttonClass()}>{m.home}</Link>} />;
  }

  return (
    <>
      <div className="mb-7 flex flex-wrap gap-2">
        <Chip active={!current} onClick={() => select()}>{m.all}</Chip>
        {categories.map((category) => (
          <Chip key={category} active={category === current} onClick={() => select(category)}>
            {categoryLabels[category]}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4">
        {data.materials.filter((item) => !current || item.category === current).map((item) => (
          <MaterialTile key={item.id} material={item} summary={summaries.get(item.id)} />
        ))}
      </div>
    </>
  );
}

export default function MaterialsPage() {
  return (
    <SessionPage>
      <PageHeader title={materials.label} trail={<Breadcrumbs items={[home, { label: materials.label }]} />} />
      <Suspense fallback={<Spinner />}>
        <ApiContent<MaterialsResponse> path="/api/materials">
          {(data) => <Catalog data={data} />}
        </ApiContent>
      </Suspense>
    </SessionPage>
  );
}
