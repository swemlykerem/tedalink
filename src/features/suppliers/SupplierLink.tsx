"use client";

import Link from "next/link";

export function SupplierLink({ id, name }: { id: string; name: string }) {
  return (
    <Link
      href={`/suppliers/${encodeURIComponent(id)}`}
      className="font-semibold text-ink underline-offset-4 hover:underline"
    >
      {name}
    </Link>
  );
}
