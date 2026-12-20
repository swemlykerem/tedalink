"use client";

import { ChevronDown } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Badge } from "@/components/ui";
import { useMember } from "@/features/session/SessionProvider";
import { SignOut } from "@/features/session/SignOut";
import type { SettingsResponse } from "@/lib/api-types";
import { useApi } from "@/lib/client";

const m = {
  account: "Hesabım", team: "Ekip", settings: "Ayarlar", example: "Örnek şirket",
  toSupplier: "Tedarikçi hesabına geç: İnegöl Ambalaj",
  toBuyer: "Alıcı hesabına geç: Nilüfer Metal Parça A.Ş.",
  upload: "Verilerini yükle",
  retrySector: "Sektör yüklenemedi. Tekrar dene",
};

export function CompanyMark({ logo, name }: { logo: string | null; name: string }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join("").toLocaleUpperCase("tr-TR");
  return (
    <span aria-hidden className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-line bg-paper text-sm font-semibold">
      {logo ? <Image unoptimized src={logo} alt="" width={40} height={40} className="size-full object-contain" /> : initials}
    </span>
  );
}

const item = "block rounded-lg px-4 py-2.5 hover:bg-paper";

export function BuyerSector({ companyId }: { companyId: string }) {
  const { data, loading, error, reload } = useApi<SettingsResponse>("/api/settings");
  if (loading) return <div aria-hidden className="h-4 w-32 rounded bg-paper motion-safe:animate-pulse" />;
  if (error) return <button type="button" className="text-xs underline" onClick={reload}>{m.retrySector}</button>;
  const sector = data?.company.id === companyId && data.company.sector.trim();
  return sector ? <p className="text-xs text-muted">{sector}</p> : null;
}

export function AccountMenu() {
  const { me: { user, organization } } = useMember();
  const ref = useRef<HTMLDetailsElement>(null);
  const [hasOpened, setHasOpened] = useState(false);
  function close() {
    if (ref.current) ref.current.open = false;
  }
  useEffect(() => {
    function outside(event: Event) {
      if (!ref.current?.contains(event.target as Node)) close();
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, []);

  return (
    <details ref={ref} className="group relative text-sm" onToggle={(event) => {
      if (event.currentTarget.open) setHasOpened(true);
    }} onKeyDown={(event) => {
      if (event.key === "Escape") {
        close();
        ref.current?.querySelector("summary")?.focus();
      }
    }}>
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl p-1 hover:bg-paper [&::-webkit-details-marker]:hidden">
        <CompanyMark {...organization} />
        <span className="hidden max-w-36 md:block">
          <span className="block truncate font-medium">{user.name}</span>
          <span className="block truncate text-xs text-muted">{organization.name}</span>
          {organization.isDemo && <Badge className="mt-1">{m.example}</Badge>}
        </span>
        <span className="sr-only">{m.account}</span>
        <ChevronDown aria-hidden size={15} className="group-open:rotate-180" />
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-72 max-w-[90vw] rounded-xl border border-line bg-white p-2 [overflow-wrap:anywhere]">
        <div className="mb-1 space-y-1 border-b border-line px-4 py-3">
          <p className="font-semibold">{user.name}</p>
          <p className="text-xs text-muted">{organization.name}</p>
          {hasOpened && organization.kind === "buyer" && organization.companyId && (
            <BuyerSector companyId={organization.companyId} />
          )}
          {organization.isDemo && <Badge className="md:hidden">{m.example}</Badge>}
        </div>
        <Link className={item} onClick={close} href="/hesabim">{m.account}</Link>
        <Link className={item} onClick={close} href="/hesabim/ekip">{m.team}</Link>
        {organization.kind === "buyer" && <Link className={item} onClick={close} href="/hesabim/ayarlar">{m.settings}</Link>}
        {organization.kind === "buyer" && <Link className={item} onClick={close} href="/ice-aktar">{m.upload}</Link>}
        {organization.isDemo && (
          <Link className={item} onClick={close} prefetch={false}
            href={organization.kind === "buyer" ? "/demo/gecis?hesap=s-inegol-ambalaj" : "/demo/gecis?hesap=buyer"}>
            {organization.kind === "buyer" ? m.toSupplier : m.toBuyer}
          </Link>
        )}
        <div className="mt-1 border-t border-line pt-1"><SignOut compact /></div>
      </div>
    </details>
  );
}
