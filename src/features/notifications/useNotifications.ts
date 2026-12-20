"use client";

import { useEffect, useRef, useState } from "react";
import { useMember } from "@/features/session/SessionProvider";
import { apiJson } from "@/lib/client";
import { inbox, type InboxItem } from "./inbox";
import type { NotificationFeed } from "./messages";
import { watchNotifications } from "./refresh";

type State = { items: InboxItem[] | null; failed: boolean };
export function subscribe(userId: string, organizationId: string, update: (state: State) => void) {
  const local = inbox(userId, organizationId);
  let latest = 0;
  let feed: NotificationFeed | undefined;
  function display(fresh = false) {
    if (feed) update({ items: local.items(feed.items, Date.now(), fresh), failed: false });
  }
  async function reload() {
    const request = ++latest;
    const result = await apiJson<NotificationFeed>("/api/notifications").catch(() => null);
    if (request !== latest) return;
    // Another tab may have switched accounts while this header was mounted.
    if (result?.userId !== userId || result.organizationId !== organizationId) {
      feed = undefined;
      update({ items: null, failed: true });
      return;
    }
    feed = result;
    display(true);
  }
  function storage(event: StorageEvent) {
    if (event.key === local.key || event.key === null) display();
  }
  window.addEventListener("storage", storage);
  const stop = watchNotifications(reload);
  return {
    reload,
    mark(ids: string[]) { local.mark(ids); display(); },
    dispose() {
      latest++;
      stop();
      window.removeEventListener("storage", storage);
    },
  };
}

// SessionShell remounts the signed-in header for each user and organization.
export function useNotifications() {
  const { me: { user, organization } } = useMember();
  const [state, setState] = useState<State>({ items: null, failed: false });
  const actions = useRef<ReturnType<typeof subscribe> | null>(null);

  useEffect(() => {
    const subscription = subscribe(user.id, organization.id, setState);
    actions.current = subscription;
    return () => {
      subscription.dispose();
      actions.current = null;
    };
  }, [user.id, organization.id]);

  return {
    ...state,
    reload: () => actions.current?.reload(),
    mark: (ids: string[]) => actions.current?.mark(ids),
  };
}
