import { connection } from "next/server";
import { getAuth } from "@/server/auth";

export async function GET(request: Request) {
  await connection();
  return (await getAuth()).handler(request);
}

export async function POST(request: Request) {
  await connection();
  return (await getAuth()).handler(request);
}
