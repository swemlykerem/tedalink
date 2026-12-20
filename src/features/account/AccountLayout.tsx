"use client";

import { ArrowUpRight, Building2, ClipboardList, Eye, House, Inbox, PackageCheck, Settings2, ShieldCheck, UserRound, Users, Warehouse } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { CompanyMark } from "@/components/shell/AccountMenu";
import { Badge, Breadcrumbs, Card, PageHeader } from "@/components/ui";
import { home } from "@/features/session/session";
import { useMember } from "@/features/session/SessionProvider";
import { kindLabel, roles } from "./helpers";

const m = {
  home: "Ana sayfa", greeting: "Merhaba", details: "Şirket bilgileri", example: "Örnek şirket",
};
const team = { href: "/hesabim/ekip", label: "Ekip", icon: Users };
const security = { href: "/hesabim/guvenlik", label: "Güvenlik", icon: ShieldCheck };
const menu = [
  { href: "/hesabim", label: "Hesabım", icon: House },
  { href: "/hesabim/profil", label: "Profilim", icon: UserRound },
  { href: "/hesabim/sirket", label: "Şirketim", icon: Building2 },
  team, security,
  { href: "/hesabim/gorunurluk", label: "Diğer firmalar ne görür?", icon: Eye },
  { href: "/hesabim/ayarlar", label: "Ayarlar", icon: Settings2 },
];
const shortcuts = {
  buyer: [
    { href: "/talepler", label: "Taleplerim", icon: ClipboardList },
    { href: "/deliveries", label: "Siparişlerim", icon: PackageCheck },
  ],
  supplier: [
    { href: "/tedarikci/talepler", label: "Gelen talepler", icon: Inbox },
    { href: "/tedarikci/kapasite", label: "Kapasitem", icon: Warehouse },
  ],
};

export function AccountLayout({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { me: { organization } } = useMember();
  const items = menu.filter(({ href }) => organization.kind === "buyer" || href !== "/hesabim/ayarlar");
  const current = items.find(({ href }) => path === href) ?? menu[0];
  const trail = [
    { label: m.home, href: home(organization.kind) },
    ...(current === menu[0] ? [] : [menu[0]]),
    { label: current.label },
  ];
  return (
    <>
      <PageHeader title={current.label} trail={<Breadcrumbs items={trail} />} />
      <div className="grid items-start gap-6 text-sm lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-9">
        <nav aria-label={menu[0].label} className="grid grid-cols-2 gap-1 rounded-xl border border-line p-2 sm:grid-cols-3 lg:grid-cols-1">
          {items.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} aria-current={path === href ? "page" : undefined}
              className="flex items-center gap-2 rounded-lg px-2 py-3 text-xs text-muted hover:bg-paper hover:text-ink aria-[current=page]:bg-paper aria-[current=page]:font-semibold aria-[current=page]:text-ink sm:px-3 sm:text-sm">
              <Icon aria-hidden size={17} strokeWidth={1.6} className="shrink-0" />{label}
            </Link>
          ))}
        </nav>
        <div className="min-w-0 space-y-5 [overflow-wrap:anywhere]">{children}</div>
      </div>
    </>
  );
}

export function AccountHome() {
  const { me: { organization, role, user } } = useMember();
  return (
    <>
      <Card tone="muted">
        <h2 className="font-display text-2xl sm:text-3xl">{m.greeting}, {user.name}</h2>
        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <CompanyMark {...organization} />
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{organization.name}</p>
            <p className="mt-1 text-xs text-muted">{kindLabel[organization.kind]}{role && ` · ${roles[role]}`}</p>
          </div>
          {organization.isDemo && <Badge variant="info">{m.example}</Badge>}
          <Link href="/hesabim/sirket" className="inline-flex items-center gap-1 text-xs underline underline-offset-4">
            {m.details}<ArrowUpRight aria-hidden size={15} />
          </Link>
        </div>
      </Card>
      <div className="grid grid-cols-2 gap-3 sm:gap-5">
        {[...shortcuts[organization.kind], team, security].map(({ href, label, icon: Icon }) => (
          <Link key={href} href={href} className="group flex flex-col gap-5 rounded-xl border border-line p-4 transition-colors hover:border-ink sm:p-6">
            <span className="flex items-start justify-between">
              <span className="grid size-12 place-items-center rounded-full bg-paper"><Icon aria-hidden strokeWidth={1.5} /></span>
              <ArrowUpRight aria-hidden size={17} className="text-muted group-hover:text-ink" />
            </span>
            <span className="font-semibold">{label}</span>
          </Link>
        ))}
      </div>
    </>
  );
}
