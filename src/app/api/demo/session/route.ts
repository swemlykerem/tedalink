import { connection } from "next/server";
import { z } from "zod";
import credentials from "../../../../../data/demo-accounts.json";
import { getAuth } from "@/server/auth";
import { examplesEnabled, publicDemos } from "@/server/db/seed";
import { error, json, withBody } from "@/server/http";
import { me, signedIn, unauthorized } from "@/server/session";

export async function POST(request: Request) {
  await connection();
  if (!examplesEnabled()) return error(404, "Sayfa bulunamadı.");
  return withBody(request, z.object({ account: z.string() }), async ({ account }) => {
    const demo = publicDemos.find(d => d.account === account);
    if (!demo) return error(404, "Örnek hesap bulunamadı.");
    const headers = new Headers(request.headers);
    headers.delete("content-length");
    headers.set("content-type", "application/json");
    const login = await (await getAuth()).handler(new Request(new URL("/api/auth/sign-in/email", request.url), {
      method: "POST", headers, body: JSON.stringify({ email: demo.email, password: credentials.password }),
    }));
    if (!login.ok) return login;
    const cookies = login.headers.getSetCookie();
    const cookie = cookies.map(value => value.split(";")[0]).join("; ");
    const identity = await signedIn(new Request(request.url, { headers: { cookie } }));
    if (!identity || identity.user.id !== demo.userId) return unauthorized();
    const response = json(await me(identity));
    for (const value of cookies) response.headers.append("set-cookie", value);
    return response;
  });
}
