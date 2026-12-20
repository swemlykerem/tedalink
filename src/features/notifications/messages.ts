import type { NotificationEvent } from "@/domain/notifications";
import { stageLabels } from "@/features/deliveries/messages";
import { disputeOrder } from "@/features/suppliers/disputes";
import { formatDate, formatQty } from "@/lib/format";

export type NotificationItem = {
  id: string;
  kind: NotificationEvent["kind"];
  text: string;
  href: string;
  time: string;
  historical: boolean;
};

export type NotificationFeed = {
  userId: string;
  organizationId: string;
  items: NotificationItem[];
};

export const messages = {
  title: "Uyarılar", readAll: "Tümünü okundu say", empty: "Henüz uyarın yok.",
  hint: "Yeni gelişmeleri burada göreceksin.",
  refresh: "Yenile", unread: (count: number) => `${count} okunmamış uyarı`,
  error: "Uyarılar yüklenemedi.", back: "Tümünü göster", missing: "Bu kayıt artık listede yok.",
  request: "Talep", risk: "Sipariş riski", dispute: "İtiraz", plan: "Alternatif bul",
  needed: "İhtiyaç", sent: "Gönderim", dispatch: "Sevk", expected: "Beklenen teslimat",
  confirmed: "Onaylandı", partial: "Kısmen onaylandı", declined: "Reddedildi",
};

export function describe(event: NotificationEvent) {
  const { name, material, recordId } = event;
  const query = `?bildirim=${encodeURIComponent(recordId)}`;
  const orderQuery = `?siparis=${encodeURIComponent(recordId)}`;
  switch (event.kind) {
    case "order":
      return {
        href: "/tedarikci/siparisler" + orderQuery,
        text: `${name} sipariş verdi: ${formatQty(event.qty, event.unit)}`,
      };
    case "receipt":
      return { href: "/tedarikci/siparisler" + orderQuery, text: `${name}: ${recordId} teslim alındı` };
    case "stage":
      return {
        href: "/deliveries" + orderQuery,
        text: `${name}: ${stageLabels[event.stage]}${event.note ? " · " + event.note : ""}`,
      };
    case "request":
      return { href: "/tedarikci/talepler" + query, text: `${name} ${formatQty(event.qty, event.unit)} talep etti` };
    case "confirmed":
    case "partial":
    case "declined": {
      const qty = formatQty(event.qty, event.unit);
      const dispatch = event.dispatch ? ` · sevk ${formatDate(event.dispatch).slice(0, -5)}` : "";
      const text = event.kind === "declined" ? `${name} talebi reddetti · ${qty}` :
        event.kind === "partial" ? `${name} talebi kısmen onayladı · ${qty}${dispatch}` :
        event.unit === "koli" ? `${name} ${qty}yi onayladı${dispatch}` :
        `${name} talebi onayladı · ${qty}${dispatch}`;
      return { href: "/talepler" + query, text };
    }
    case "opened":
      return {
        href: `/suppliers/${encodeURIComponent(event.supplierId)}${query}#itirazlar`,
        text: `${name} itiraz açtı · ${disputeOrder(event.orderId)}`,
      };
    case "accepted":
    case "rejected":
      return {
        href: "/tedarikci/itirazlar" + query,
        text: `${name} itirazını ${event.kind === "accepted" ? "kabul etti" : "reddetti"} · ${disputeOrder(event.orderId)}`,
      };
    case "risk":
      return { href: "/uretici" + query + "#uyarilar", text: `${name} · ${material} siparişinde risk var` };
  }
}
