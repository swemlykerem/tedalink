"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { Button } from "@/components/ui";
import { useMember } from "@/features/session/SessionProvider";
import type { DeliveryRow } from "@/lib/api-types";
import { formatDate, formatQty } from "@/lib/format";
import { messages, stageCopy as m, supplyLabels } from "./messages";
import type { TrackedOrder } from "./stages";
import { StageActions, Timeline } from "./Tracking";

export function OrderDetail({ order, onClose, reload, supplyStatus }: {
  order: TrackedOrder;
  supplyStatus?: DeliveryRow["supplyStatus"];
  onClose: () => void;
  reload: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  const { me } = useMember();
  const [receipt, setReceipt] = useState<TrackedOrder>();
  useEffect(() => { dialog.current?.showModal(); }, []);

  return (
    <dialog ref={dialog} aria-labelledby={title} onClose={onClose}
      className="m-auto max-h-[88dvh] w-[calc(100%-2rem)] max-w-lg overflow-auto overscroll-contain rounded-xl bg-white p-5 text-sm text-ink backdrop:bg-ink/40 sm:p-7">
      <div className="flex items-center justify-between gap-3">
        <h2 id={title} className="text-xs font-semibold tracking-widest uppercase">
          {order.isSample ? m.sample : m.details} · {order.orderId}
        </h2>
        <Button variant="ghost" size="sm" aria-label={m.close} onClick={() => dialog.current?.close()}>
          <X size={18} aria-hidden />
        </Button>
      </div>
      <p className="mt-4 font-display text-xl">{order.supplierName}</p>
      <p className="mt-1">{order.materialName} · {formatQty(order.qty, order.unit)}</p>
      {supplyStatus && !(receipt ?? order).deliveryDate && <p className="mt-1 font-medium">{supplyLabels[supplyStatus]}</p>}
      <p className="mt-1 text-xs text-muted">{messages.promised} · {formatDate(order.promisedDeliveryDate)}</p>
      <div className="my-5 border-t border-line pt-5">
        <Timeline history={(receipt ?? order).history} />
      </div>
      {receipt ? <p role="status">{m.delivered}</p> : me.role !== "viewer" && (
        <StageActions buyer order={order} onSaved={updated => { setReceipt(updated); reload(); }} />
      )}
    </dialog>
  );
}
