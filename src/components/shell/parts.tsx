"use client";

import { ShieldCheck } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { assistantName } from "@/features/assistant/messages";
import { LogoMark } from "./Logo";

export type Role = "buyer" | "supplier";

export function Wordmark({ role }: { role?: Role }) {
  return (
    <span className="inline-flex h-[38px] w-fit items-center gap-2 align-middle leading-none select-none">
      <LogoMark />
      <span className="flex flex-col">
        <span className="font-display text-[28px]/[25px] tracking-[-0.03em] text-ink">Tedalink</span>
        {role === "supplier" && (
          <span className="mt-0.5 self-end pr-1 text-[11px] font-semibold tracking-[0.06em] text-accent">
            tedarikçi paneli
          </span>
        )}
      </span>
    </span>
  );
}

export function IconLink({ href, icon, label, count, mobile }: {
  href: string;
  icon: ReactNode;
  label: string;
  count?: number;
  mobile?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`relative ${mobile ? "flex" : "hidden sm:flex"} min-w-16 flex-col items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-medium text-muted transition-colors hover:bg-paper hover:text-ink`}
    >
      <span aria-hidden className="text-ink">{icon}</span>
      {label}
      {!!count && (
        <span key={count} className="count-bump absolute top-0 right-3 grid min-w-4.5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
          {count}
        </span>
      )}
    </Link>
  );
}

export function NavBar({ items }: { items: { href: string; label: string; match: string }[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Ana menü" className="border-b border-line bg-white">
      <ul className="mx-auto flex max-w-7xl justify-start gap-1 overflow-x-auto px-4 md:justify-center">
        {items.map(({ href, label, match }) => {
          const active = match === pathname || (match !== "/uretici" && match !== "/tedarikci" && pathname.startsWith(match));
          return (
            <li key={href}>
              <Link
                href={href}
                aria-current={active ? "page" : undefined}
                className={`block border-b-2 px-4 py-3.5 text-[14px] font-medium tracking-[0.03em] whitespace-nowrap transition-colors ${
                  active ? "border-ink text-ink" : "border-transparent text-muted hover:text-ink"
                }`}
              >
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function HeaderFrame({ role, middle, right, nav }: {
  role: Role;
  middle?: ReactNode;
  right: ReactNode;
  nav: ReactNode;
}) {
  const home = role === "supplier" ? "/tedarikci" : "/uretici";
  return (
    <header className="bg-white">
      <div className="hidden border-b border-line md:block">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-6 px-6 py-1.5 text-[12px] text-muted">
          <span className="mr-auto inline-flex items-center gap-1.5">
            <ShieldCheck aria-hidden size={13} /> Puanlar yalnızca ölçülen teslimat verisinden
          </span>
          <Link href="/yardim" className="hover:text-ink">Yardım merkezi</Link>
        </div>
      </div>
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 gap-y-3 px-4 md:gap-x-5 md:px-6 py-4">
        <Link href={home} aria-label="Ana sayfa">
          <Wordmark role={role} />
        </Link>
        {middle && <div className="order-3 w-full lg:order-none lg:w-auto lg:flex-1">{middle}</div>}
        <div className="relative ml-auto flex items-center gap-1">{right}</div>
      </div>
      <div aria-hidden className="h-[3px] bg-gradient-to-r from-accent via-accent to-ink" />
      {nav}
    </header>
  );
}

const footerColumns = [
  {
    title: "Ürün",
    links: [
      { href: "/assistant", label: assistantName },
      { href: "/malzemeler", label: "Malzemeler" },
      { href: "/tedarikci", label: "Tedarikçi Paneli" },
    ],
  },
  {
    title: "Destek",
    links: [
      { href: "/yardim", label: "Yardım merkezi" },
      { href: "/yardim#puan", label: "Puan nasıl hesaplanır?" },
      { href: "/yardim#oneri", label: "Öneri nasıl sıralanır?" },
    ],
  },
  {
    title: "Yasal",
    links: [
      { href: "/kvkk", label: "KVKK aydınlatma metni" },
      { href: "/kvkk#veri", label: "Veri paylaşım ilkeleri" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-20 border-t border-line bg-paper">
      <div className="mx-auto grid max-w-7xl gap-10 px-6 py-12 md:grid-cols-[1.4fr_repeat(3,1fr)]">
        <div className="space-y-3">
          <Wordmark />
          <p className="max-w-xs text-[13px]/5 text-muted">
            Tedarik riskini erken gör, alternatifini saniyeler içinde bul.
          </p>
        </div>
        {footerColumns.map((column) => (
          <div key={column.title}>
            <h2 className="mb-3 text-[11px] font-semibold tracking-[0.14em] text-ink uppercase">{column.title}</h2>
            <ul className="space-y-2 text-[13px] text-muted">
              {column.links.map((link) => (
                <li key={link.href}><Link href={link.href} className="hover:text-ink hover:underline">{link.label}</Link></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-7xl flex-wrap justify-between gap-2 px-6 py-4 text-[12px] text-muted">
          <span>© 2026 Tedalink</span>
        </div>
      </div>
    </footer>
  );
}
