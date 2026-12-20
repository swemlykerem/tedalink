import { connection } from "next/server";
import { examplesEnabled, publicDemos } from "@/server/db/seed";
import { error, json } from "@/server/http";

export async function GET() {
  await connection();
  if (!examplesEnabled()) return error(404, "Sayfa bulunamadı.");
  return json({ accounts: publicDemos.map(({ account, label, kind }) => ({ account, label, kind })) });
}
