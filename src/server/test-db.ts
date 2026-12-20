import { afterAll, beforeAll, expect } from "vitest";
import { POST as demoSession } from "@/app/api/demo/session/route";
import credentials from "../../data/demo-accounts.json";
import { DEV_BASE_URL, getAuth } from "./auth";
import { closeDatabase, database } from "./db/client";
import { loadDataset, type Scope } from "./db/dataset";
import { demos, publicDemos } from "./db/seed";

export function scopeFor(id: string): Scope {
  const { organizationId, userId, kind } = demos.find(account => account.id === id)!;
  return {
    organizationId, userId, isDemo: true, today: "2026-12-20",
    companyId: kind === "buyer" ? id : null, supplierId: kind === "supplier" ? id : null,
  };
}

export const buyer = scopeFor("c1");
export const snapshot = () => loadDataset(buyer);

export function cookies(response: Response) {
  return response.headers.getSetCookie().map(value => value.split(";")[0]).join("; ");
}

export function api(path: string, cookie = "", body?: unknown, method = body ? "POST" : "GET") {
  return new Request(new URL(path, DEV_BASE_URL), {
    method, headers: { cookie, "content-type": "application/json", origin: DEV_BASE_URL },
    body: JSON.stringify(body),
  });
}

export async function login(account: string) {
  // Isolation tests also need real sessions for fixtures outside the public picker.
  const fixture = demos.find(d => d.account === account);
  if (!fixture) throw new Error("Unknown test account");
  const response = publicDemos.includes(fixture)
    ? await demoSession(api("/api/demo/session", "", { account }))
    : await (await getAuth()).handler(api("/api/auth/sign-in/email", "", {
      email: fixture.email, password: credentials.password,
    }));
  expect(response.status).toBe(200);
  return cookies(response);
}

export function setupTestDatabase() {
  beforeAll(async () => { await database(); }, 60000);
  afterAll(closeDatabase, 15000);
}
