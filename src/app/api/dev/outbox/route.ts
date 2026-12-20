import { desc } from "drizzle-orm";
import { connection } from "next/server";
import { database } from "@/server/db/client";
import { mailOutbox } from "@/server/db/schema";
import { error, json } from "@/server/http";

export async function GET() {
  await connection();
  if (process.env.NODE_ENV === "production") return error(404, "Sayfa bulunamadı.");
  const mails = await (await database()).query.mailOutbox.findMany({
    columns: { to: true, subject: true, link: true, sentAt: true },
    orderBy: desc(mailOutbox.sentAt),
  });
  return json({ mails });
}
