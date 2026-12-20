"use client";

import Link from "next/link";
import { Badge, buttonClass, DataTable, type Column } from "@/components/ui";
import type { SupplierDetailResponse } from "@/lib/api-types";
import { formatTry } from "@/lib/format";
import { capacityLines } from "./display";
import { approvals, messages as m } from "./messages";

type MaterialRow = SupplierDetailResponse["materials"][number];

const columns: Column<MaterialRow>[] = [
  { key: "material", header: m.material, render: (row) => row.material.name },
  {
    key: "approval", header: m.approval,
    render: ({ approval }) => (
      <Badge variant={approvals[approval].variant}>{approvals[approval].label}</Badge>
    ),
  },
  {
    key: "statedPrepDays", header: m.prep,
    render: ({ statedPrepDays }) => `${statedPrepDays} ${m.workdays}`,
  },
  {
    key: "capacity", header: m.capacity,
    render: ({ capacity, material }) => capacity.length ? (
      <ul className="space-y-1 whitespace-nowrap tabular-nums">
        {capacityLines(capacity, material.unit).map(({ weekStart, text, updated }) => (
          <li key={weekStart} title={updated}>{text}</li>
        ))}
      </ul>
    ) : "—",
  },
  {
    key: "lastUnitPriceTry", header: m.price, align: "right",
    render: ({ lastUnitPriceTry }) => lastUnitPriceTry === null ? "—" : formatTry(lastUnitPriceTry),
  },
  {
    key: "action", header: m.action, align: "right",
    render: ({ material }) => (
      <Link
        href={`/malzeme/${encodeURIComponent(material.id)}`}
        aria-label={`${m.viewMaterial} · ${material.name}`}
        className={`${buttonClass("secondary", "sm")} whitespace-nowrap`}
      >
        {m.viewMaterial}
      </Link>
    ),
  },
];

export function MaterialsTable({ materials }: Pick<SupplierDetailResponse, "materials">) {
  return (
    <DataTable
      columns={columns}
      rows={materials}
      rowKey={(row) => row.material.id}
      emptyText={m.noMaterials}
    />
  );
}
