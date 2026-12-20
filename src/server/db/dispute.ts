import type { Dispute } from "@/domain/types";

// The existing text column holds plain supplier drafts. Store both messages on
// rejection without putting private correspondence in the permanent audit log.
const prefix = "dispute:v1:";

export function rejectionText(text: string, reason?: string) {
  // Escape drafts that resemble a stored reply, even if the buyer left no reason.
  if (!reason && !text.startsWith(prefix)) return text;
  return prefix + JSON.stringify({ text, reason });
}

export function readDispute(row: Dispute): Dispute & { reason?: string } {
  if (row.status !== "rejected" || !row.text.startsWith(prefix)) return row;
  try {
    const messages = JSON.parse(row.text.slice(prefix.length));
    if (typeof messages?.text === "string") {
      return { ...row, text: messages.text, reason: typeof messages.reason === "string" ? messages.reason : undefined };
    }
  } catch {
    // A legacy plain-text draft can start with the same prefix.
  }
  return row;
}
