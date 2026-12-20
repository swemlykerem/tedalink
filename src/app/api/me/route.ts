import { connection } from "next/server";
import { json } from "@/server/http";
import { me, signedIn, unauthorized } from "@/server/session";

export async function GET(request: Request) {
  await connection();
  const identity = await signedIn(request);
  return identity ? json(await me(identity)) : unauthorized();
}
