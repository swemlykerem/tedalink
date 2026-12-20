"use client";
// The request basket: offers the buyer wants to ask about, sent together as availability
// requests. Kept in localStorage so it survives page changes; read through
// useSyncExternalStore so the server render (empty basket) never mismatches.
import { useLayoutEffect, useSyncExternalStore } from "react";
import type { IsoDate, MaterialUnit } from "@/domain/types";
import { useMember } from "@/features/session/SessionProvider";

export interface CartItem {
  supplierId: string;
  supplierName: string;
  city: string;
  relation: "own" | "network";
  materialId: string;
  materialName: string;
  unit: MaterialUnit;
  qty: number;
  neededBy: IsoDate;
  /** Expected total when it was added; null when the price is unknown. */
  expectedTotalTry: number | null;
  onTimeProbability: number;
  addedAt: string;
}

export const itemKey = (item: Pick<CartItem, "supplierId" | "materialId">) => `${item.supplierId}|${item.materialId}`;

/** Adding an offer already in the basket replaces it (new quantity or date). */
export function withItem(items: readonly CartItem[], item: CartItem): CartItem[] {
  return [...items.filter((i) => itemKey(i) !== itemKey(item)), item];
}

export function withoutItem(items: readonly CartItem[], key: string): CartItem[] {
  return items.filter((i) => itemKey(i) !== key);
}

const EMPTY: CartItem[] = [];
const listeners = new Set<() => void>();
let storageKey: string | null = null;
let cache: CartItem[] | null = null;

function read(): CartItem[] {
  if (!storageKey) return EMPTY;
  if (cache) return cache;
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    cache = Array.isArray(parsed) ? (parsed as CartItem[]) : [];
  } catch {
    cache = [];
  }
  return cache;
}

function write(next: CartItem[]) {
  if (!storageKey) return;
  cache = next;
  try {
    localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // Private mode or full storage: the basket still works for this page.
  }
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === storageKey || event.key === null) {
      cache = null;
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

const basketKey = (organizationId: string, userId: string) =>
  "tedarik-talep-sepeti:" + JSON.stringify([organizationId, userId]);

export const cart = {
  open(organizationId: string, userId: string) {
    const key = basketKey(organizationId, userId);
    if (storageKey !== key) {
      storageKey = key;
      cache = null;
    }
    return read();
  },
  add: (item: CartItem) => write(withItem(read(), item)),
  remove: (key: string) => write(withoutItem(read(), key)),
  clear: () => write([]),
};

function useBuyerCart(): CartItem[] {
  const { me } = useMember();
  // The signed-in shell mounts one buyer at a time. Never adopt an unowned
  // legacy basket or render a previous session's cached lines during a switch.
  const key = basketKey(me.organization.id, me.user.id);
  useLayoutEffect(() => {
    cart.open(me.organization.id, me.user.id);
  }, [me.organization.id, me.user.id]);
  return useSyncExternalStore(subscribe, () => storageKey === key ? read() : EMPTY, () => EMPTY);
}

export const useCart = typeof window === "undefined" ? () => EMPTY : useBuyerCart;
