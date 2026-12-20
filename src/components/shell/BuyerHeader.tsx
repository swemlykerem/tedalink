"use client";

import { ArrowRight, Search, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { assistantName } from "@/features/assistant/messages";
import { useCart } from "@/features/cart/store";
import { AccountMenu } from "./AccountMenu";
import { NotificationBell } from "./NotificationBell";
import { HeaderFrame, IconLink, NavBar } from "./parts";

const nav = [
  { href: "/uretici", label: "Ana Sayfa", match: "/uretici" },
  { href: "/malzemeler", label: "Malzemeler", match: "/malzeme" },
  { href: "/stok", label: "Stok", match: "/stok" },
  { href: "/uretim", label: "Üretim planı", match: "/uretim" },
  { href: "/assistant", label: assistantName, match: "/assistant" },
  { href: "/talepler", label: "Taleplerim", match: "/talepler" },
  { href: "/deliveries", label: "Siparişler ve Teslimatlar", match: "/deliveries" },
  { href: "/suppliers", label: "Tedarikçiler", match: "/suppliers" },
];

/** The buyer's search box: a sentence goes to the assistant, which reads it. */
function NeedSearch() {
  const router = useRouter();
  const [text, setText] = useState("");
  return (
    <form
      role="search"
      className="flex h-11 w-full max-w-2xl items-center rounded-full border border-line bg-white transition-colors focus-within:border-accent focus-within:ring-4 focus-within:ring-accent-soft hover:border-muted"
      onSubmit={(event) => {
        event.preventDefault();
        const query = text.trim();
        if (query) router.push(`/assistant?text=${encodeURIComponent(query)}`);
      }}
    >
      <Search aria-hidden className="ml-4 size-4 shrink-0 text-muted" />
      <input
        aria-label="İhtiyacını yaz"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="Örn. 23 Aralık'a 2.000 koli"
        className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none placeholder:text-muted"
      />
      <button
        type="submit"
        className="mr-1 inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full bg-accent px-4 text-sm font-semibold text-white transition-colors hover:bg-accent-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      >
        Alternatif bul
        <ArrowRight aria-hidden className="size-4" />
      </button>
    </form>
  );
}

export function BuyerHeader() {
  const cart = useCart();
  return (
    <HeaderFrame
      role="buyer"
      middle={<NeedSearch />}
      right={
        <>
          <NotificationBell />
          <IconLink href="/sepet" icon={<ShoppingBag size={20} strokeWidth={1.6} />} label="Talep sepeti"
            count={cart.length} mobile />
          <AccountMenu />
        </>
      }
      nav={<NavBar items={nav} />}
    />
  );
}
