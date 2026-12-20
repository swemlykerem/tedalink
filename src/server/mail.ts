import { APIError } from "better-auth/api";
import { errors } from "@/features/auth/messages";
import { database } from "./db/client";
import { mailOutbox } from "./db/schema";

export const mailSenderName = "Tedalink";

type Message = Pick<typeof mailOutbox.$inferInsert, "to" | "subject" | "text" | "link">;

export interface MailProvider {
  send(message: Message): Promise<void>;
}

const outbox: MailProvider = {
  async send(message) {
    await (await database()).insert(mailOutbox).values(message);
    // Never log links, tokens, addresses or customer data.
    console.info("[mail] " + message.subject);
  },
};

export function requireMail(provider?: MailProvider) {
  if (provider) return provider;
  if (process.env.NODE_ENV === "production") {
    throw new APIError("FORBIDDEN", { code: "MAIL_DISABLED", message: errors.mailDisabled });
  }
  return outbox;
}

export async function sendMail(message: Message, provider?: MailProvider) {
  await requireMail(provider).send(message);
}
