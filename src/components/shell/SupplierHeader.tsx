"use client";

import { Award, Inbox, MessageSquareWarning } from "lucide-react";
import { useSupplierArea } from "@/features/supplier-area/SupplierContext";
import { AccountMenu } from "./AccountMenu";
import { NotificationBell } from "./NotificationBell";
import { HeaderFrame, IconLink, NavBar } from "./parts";

const pages = [
  { href: "/tedarikci", label: "Ana Sayfa" },
  { href: "/tedarikci/talepler", label: "Gelen Talepler" },
  { href: "/tedarikci/kapasite", label: "Kapasitem" },
  { href: "/tedarikci/puan", label: "Puanım" },
  { href: "/tedarikci/itirazlar", label: "İtirazlarım" },
];

export function SupplierHeader() {
  const { portal, link } = useSupplierArea();
  const pending = portal?.requests.filter((r) => r.status === "pending").length;
  const openDisputes = portal?.disputes.filter((d) => d.status === "open").length;
  return (
    <HeaderFrame
      role="supplier"
      right={
        <>
          <NotificationBell />
          <IconLink href={link("/tedarikci/talepler")} icon={<Inbox size={20} strokeWidth={1.6} />}
            label="Talepler" count={pending} />
          <IconLink href={link("/tedarikci/puan")} icon={<Award size={20} strokeWidth={1.6} />} label="Puanım" />
          <IconLink href={link("/tedarikci/itirazlar")} icon={<MessageSquareWarning size={20} strokeWidth={1.6} />}
            label="İtirazlar" count={openDisputes} />
          <AccountMenu />
        </>
      }
      nav={<NavBar items={pages.map((page) => ({ href: link(page.href), label: page.label, match: page.href }))} />}
    />
  );
}
