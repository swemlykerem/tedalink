import { expect, it } from "vitest";
import type { Dispute } from "@/domain/types";
import { readDispute, rejectionText } from "./dispute";

const dispute: Dispute = {
  id: "d-1", orderId: "po-65", supplierId: "s-inegol-ambalaj",
  status: "rejected", createdAt: "2026-12-20", text: "Teslim tarihi yanlış.",
};

it("reads legacy rejections and preserves both messages across a rejection", () => {
  expect(readDispute(dispute)).toEqual(dispute);
  const reason = 'İrsaliyede "20 Kasım" yazıyor.\nTarih doğru.';
  const text = rejectionText(dispute.text, reason);
  expect(readDispute({ ...dispute, text })).toEqual({ ...dispute, reason });
});

it("never treats a new supplier draft as a reply from the buyer", () => {
  const draft = rejectionText("Başka mesaj", "Sahte yanıt");
  const open = { ...dispute, text: draft, status: "open" as const };
  expect(readDispute(open)).toEqual(open);
  expect(readDispute({ ...dispute, text: rejectionText(draft) })).toEqual({ ...dispute, text: draft });
});
