import { elapsedTime } from "@/domain/notifications";
import type { NotificationItem } from "./messages";

export type InboxItem = NotificationItem & { unread: boolean };
type History = { read: string[]; risks: Record<string, number> };

// Pilot limitation: read receipts and risk first-seen times belong to this browser only.
// Clearing site data or using another device loses them. Never persist notification text.
export function inbox(userId: string, organizationId: string) {
  const key = "notifications:" + JSON.stringify([userId, organizationId]);
  let history: History = { read: [], risks: {} };
  let memoryOnly = false;
  function load() {
    if (memoryOnly) return;
    try {
      const saved = JSON.parse(localStorage.getItem(key) ?? "null");
      if (Array.isArray(saved?.read) && saved.read.every((id: unknown) => typeof id === "string") &&
        saved.risks && typeof saved.risks === "object") history = saved;
      else history = { read: [], risks: {} };
    } catch { /* Storage can be unavailable in private browsing. */ }
  }
  function save(next: History) {
    if (JSON.stringify(history) === JSON.stringify(next)) return;
    history = next;
    try { localStorage.setItem(key, JSON.stringify(history)); } catch { memoryOnly = true; }
  }
  function items(feed: NotificationItem[], now: number, fresh = true): InboxItem[] {
    load();
    const read = new Set(history.read);
    const risks: Record<string, number> = {};
    const result = feed.map(item => {
      let time = item.time;
      if (item.kind === "risk") {
        const first = history.risks[item.id];
        risks[item.id] = Number.isFinite(first) ? first : now;
        time = elapsedTime(now - risks[item.id]);
      }
      return { ...item, time, unread: !item.historical && !read.has(item.id) };
    });
    // Forget resolved risks so a subsequent appearance can raise the bell again.
    // A storage event in a tab with an older snapshot must never overwrite the newer one.
    if (fresh) save({ read: history.read.filter(id => !id.startsWith("risk:") || id in risks), risks });
    return result.sort((a, b) => Number(b.unread) - Number(a.unread));
  }
  function mark(ids: string[]) {
    load();
    save({ ...history, read: [...new Set([...history.read, ...ids])] });
  }
  return { key, items, mark };
}
