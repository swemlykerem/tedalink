"use client";

import { SessionPage } from "@/components/shell/SessionShell";
import { useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { Check, ShoppingBag, X } from "lucide-react";
import {
  Badge, Breadcrumbs, Button, buttonClass, Card, EmptyState, InfoNote, Input, PageHeader, Spinner,
} from "@/components/ui";
import { cart, itemKey, useCart, type CartItem } from "@/features/cart/store";
import { RetryNote } from "@/features/overview/ApiContent";
import { groupByMaterial } from "@/features/store/helpers";
import { home, materials, messages as m } from "@/features/store/messages";
import { RelationBadge, SupplierDemoLink } from "@/features/store/OfferCard";
import { QuantityField } from "@/features/store/QuantityField";
import { sendBasket, supplierInbox } from "@/features/store/requests";
import { formatTry } from "@/lib/format";
import { useMember } from "@/features/session/SessionProvider";

function Success({ sent, isDemo }: { sent: CartItem[]; isDemo: boolean }) {
  const suppliers = new Map(sent.map((item) => [item.supplierId, item.supplierName]));
  return (
    <section className="mx-auto max-w-2xl rounded-2xl border border-line bg-paper p-6 text-center sm:p-10">
      <Check aria-hidden className="mx-auto mb-3 size-9 text-emerald-700" />
      <h2 role="status" className="text-2xl font-light tabular-nums">{m.success(sent.length)}</h2>
      <ul className="my-6 divide-y divide-line border-y border-line">
        {[...suppliers].map(([id, name]) => (
          <li key={id} className="flex flex-wrap items-center justify-between gap-2 py-4 text-sm">
            <span className="font-medium">{name}</span>
            <SupplierDemoLink isDemo={isDemo} href={supplierInbox(id)} />
          </li>
        ))}
      </ul>
      <Link href={materials.href} className={buttonClass()}>{m.back}</Link>
    </section>
  );
}

type LineProps = {
  item: CartItem;
  busy: boolean;
  sending: boolean;
  error?: string;
  retry: () => void;
};

function BasketLine({ item, busy, sending, error, retry }: LineProps) {
  const line = useRef<HTMLDivElement>(null);
  function retryValidLine() {
    const invalid = line.current?.querySelector<HTMLInputElement>("input:invalid");
    if (invalid) invalid.reportValidity();
    else retry();
  }

  return (
    <div ref={line} className="space-y-4 py-5 first:pt-0 last:pb-0">
      <div className="flex items-start justify-between gap-2">
        <div className="space-y-1">
          <h3 className="font-semibold">{item.supplierName}</h3>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
            {item.city} <RelationBadge relation={item.relation} />
          </div>
        </div>
        <Button size="sm" variant="ghost" disabled={busy} aria-label={m.remove(item.supplierName, item.materialName)}
          onClick={() => cart.remove(itemKey(item))}>
          <X aria-hidden size={18} />
        </Button>
      </div>
      <div className="grid items-end gap-4 sm:grid-cols-[1fr_1fr_1fr]">
        <QuantityField qty={item.qty} unit={item.unit} disabled={busy} onChange={(qty) => cart.add({ ...item, qty })} />
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          {m.date}
          <Input type="date" required defaultValue={item.neededBy} disabled={busy} onChange={({ currentTarget }) => {
            if (currentTarget.validity.valid) cart.add({ ...item, neededBy: currentTarget.value });
          }} />
        </label>
        <div className="text-xs text-muted tabular-nums sm:text-right">
          {m.snapshot}
          <p className="text-xl font-light text-ink">
            {item.expectedTotalTry === null ? m.quoteRequired : formatTry(item.expectedTotalTry)}
          </p>
          {m.timely(item.onTimeProbability)}
        </div>
      </div>
      {sending && <p role="status" className="flex items-center gap-2 text-sm"><Spinner />{m.sending}</p>}
      {error && !sending && <RetryNote error={error} retry={retryValidLine} />}
    </div>
  );
}

function Basket() {
  const { me } = useMember();
  const items = useCart();
  const [pending, setPending] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sent, setSent] = useState<CartItem[]>([]);
  const busy = pending !== null;

  async function send(lines: CartItem[]) {
    if (busy) return;
    await sendBasket(lines, (item) => setPending(itemKey(item)), (item, error) => {
      const key = itemKey(item);
      if (error) {
        setErrors((previous) => ({ ...previous, [key]: error }));
      } else {
        setSent((previous) => [...previous, item]);
        cart.remove(key);
      }
    });
    setPending(null);
  }

  if (!items.length) {
    if (sent.length) return <Success sent={sent} isDemo={me.organization.isDemo} />;
    return <EmptyState icon={<ShoppingBag size={40} />} title={m.empty} text={m.emptyText}
      action={<Link href={materials.href} className={buttonClass()}>{m.browse}</Link>} />;
  }

  const groups = groupByMaterial(items);
  const suppliers = new Set(items.map((item) => item.supplierId));
  const known = items.filter((item) => item.expectedTotalTry !== null);
  const total = known.reduce((sum, item) => sum + (item.expectedTotalTry ?? 0), 0);

  return (
    <form className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]" onSubmit={(event) => {
      event.preventDefault();
      void send(groups.flat());
    }}>
      <div className="min-w-0 space-y-5">
        {groups.map((lines) => {
          const { materialId, materialName } = lines[0];
          return (
            <Card key={materialId} title={
              <Link href={`/malzeme/${encodeURIComponent(materialId)}`} className="underline-offset-4 hover:underline">
                {materialName}
              </Link>
            }>
              <fieldset disabled={busy} className="min-w-0 divide-y divide-line">
                {lines.map((item) => (
                  <BasketLine key={itemKey(item)} item={item} busy={busy} sending={pending === itemKey(item)}
                    error={errors[itemKey(item)]} retry={() => send([item])} />
                ))}
              </fieldset>
            </Card>
          );
        })}
      </div>
      <aside className="min-w-0 lg:sticky lg:top-6">
        <Card title={m.summary}>
          <div className="space-y-5 text-sm">
            <p>{m.counts(suppliers.size, groups.length)}</p>
            <div className="border-t border-line pt-4">
              <p className="text-[13px] text-muted">{m.subtotal}</p>
              <p className="mt-1 text-3xl font-light tracking-tight tabular-nums">
                {known.length ? formatTry(total) : m.quoteRequired}
              </p>
              <p className="mt-2 text-xs/5 text-muted">{m.estimateNote}</p>
            </div>
            <InfoNote>{m.note}</InfoNote>
            <Button type="submit" variant="accent" size="lg" className="w-full" loading={busy}>
              {m.send(items.length)}
            </Button>
            {!!sent.length && (
              <ul aria-live="polite" className="space-y-2 text-xs">
                {sent.map((item) => (
                  <li key={itemKey(item)} className="flex flex-wrap items-center justify-between gap-1">
                    {item.materialName} · {item.supplierName}
                    <Badge variant="good">{m.delivered}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      </aside>
    </form>
  );
}

// Wait for the localStorage snapshot before deciding that a returning buyer's basket is empty.
const subscribe = () => () => {};
export default function BasketPage() {
  const hydrated = useSyncExternalStore(subscribe, () => true, () => false);
  return (
    <SessionPage>
      <PageHeader title={m.basket} trail={<Breadcrumbs items={[home, { label: m.basket }]} />} />
      {hydrated ? <Basket /> : <Spinner />}
    </SessionPage>
  );
}
