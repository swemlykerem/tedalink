import { beforeAll, expect, it, vi } from "vitest";
import { GET as portal } from "@/app/api/portal/route";
import { GET as detail } from "@/app/api/suppliers/[id]/route";
import { factoryProfile, trustBadge } from "@/domain/trust";
import type { SupplierCertificate } from "@/domain/types";
import type { PortalResponse, SupplierDetailResponse } from "@/lib/api-types";
import { api, buyer, login, setupTestDatabase } from "@/server/test-db";
import { GET, POST } from "./route";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();
const path = "/api/certificates";
const supplierId = "s-inegol-ambalaj";
const certificate = {
  kind: "TSE", number: "AB-1234", issuer: "Anadolu Belgelendirme",
  validFrom: "2026-01-01", expiresOn: "2028-12-31", documentUrl: "https://belge.example/1234",
};
const profile = {
  sectors: "Otomotiv", contactName: "İpek Çınarlı", contactRole: "Kalite müdürü",
  capacity: "Haftada 800 koli", openToVisits: false, about: "Kutu üretiyoruz.",
};
const edit = { action: "profile", employeeRange: "20-49", foundedYear: 2001, profile };
let owner: string, reader: string, stranger: string;
beforeAll(async () => {
  owner = await login(supplierId);
  reader = await login("buyer");
  stranger = await login("s-marmara-koli");
});

const write = (body: object, cookie = owner) => POST(api(path, cookie, { supplierId, ...body }));
async function supplier() {
  const response = await detail(api("/api/suppliers/" + supplierId, reader), { params: Promise.resolve({ id: supplierId }) });
  expect(response.status).toBe(200);
  return ((await response.json()) as SupplierDetailResponse).supplier;
}
const documents = async () => (await supplier()).certificates!;

it("restricts all writes to the signed-in supplier and exposes only badge fields in the buyer lookup", async () => {
  const before = await supplier();
  for (const change of [edit, { action: "add", certificate }, ...["remove", "verify", "renew"].map(action =>
    ({ action, id: before.certificates![2].id, ...(action === "renew" && { certificate }) }))]) {
    expect((await write(change, reader)).status).toBe(403);
    expect((await write(change, stranger)).status).toBe(403);
    expect((await write(change, "")).status).toBe(401);
  }
  expect(await supplier()).toEqual(before);
  const rows: { id: string; certificates: SupplierCertificate[] }[] = await (await GET(api(path, reader))).json();
  const items = rows.find(row => row.id === supplierId)!.certificates;
  expect(trustBadge(items, buyer.today).count).toBe(2);
  expect(items[0]).not.toHaveProperty("number");
  expect((await GET(api(path, stranger))).status).toBe(403);
});

it("verifies İnegöl's pending ISO 14001 using platform identity and the session date", async () => {
  const mine: PortalResponse = await (await portal(api("/api/portal", owner))).json();
  const item = mine.supplier.certificates!.find(c => c.kind === "ISO 14001")!;
  expect(item.source).toBe("declared");
  expect((await write({ action: "verify", id: item.id })).status).toBe(200);
  const items = await documents();
  expect(items.find(c => c.id === item.id)).toMatchObject({
    source: "verified", verifiedBy: "Platform", verifiedOn: buyer.today,
  });
  expect(trustBadge(items, buyer.today).count).toBe(3);
});

it("rejects forged verification, malformed numbers, unsafe URLs, invalid dates and oversized profiles", async () => {
  const before = await supplier();
  for (const change of [{ source: "verified" }, { verifiedOn: buyer.today }, { number: "ABC" },
    { documentUrl: "javascript:alert(1)" }, { validFrom: "2026-02-30" }, { expiresOn: "2025-12-30" }]) {
    expect((await write({ action: "add", certificate: { ...certificate, ...change } })).status).toBe(400);
  }
  expect((await write({ ...edit, profile: { ...profile, about: "a".repeat(401) } })).status).toBe(400);
  expect((await write({ ...edit, foundedYear: 2027 })).status).toBe(400);
  expect(await supplier()).toEqual(before);
});

it("adds, verifies, renews and removes, preserving the public profile even with zero certificates", async () => {
  expect((await write(edit)).status).toBe(200);
  expect((await write({ action: "add", certificate })).status).toBe(200);
  const added = (await documents()).find(c => c.kind === certificate.kind)!;
  expect(added).toMatchObject({ ...certificate, source: "declared" });
  const id = added.id;
  expect((await write({ action: "verify", id })).status).toBe(200);
  expect((await write({ action: "renew", id, certificate: {
    ...certificate, validFrom: "2027-01-01", expiresOn: "2029-12-31",
  } })).status).toBe(200);
  const renewed = (await documents()).find(c => c.id === id)!;
  expect(renewed.source).toBe("declared");
  expect(renewed.verifiedOn).toBeUndefined();
  expect(renewed.verifiedBy).toBeUndefined();
  expect((await write({ action: "verify", id })).status).toBe(400);
  for (const item of await documents()) expect((await write({ action: "remove", id: item.id })).status).toBe(200);
  const result = await supplier();
  expect(result).toMatchObject({ certificates: [], employeeRange: "20-49", foundedYear: 2001 });
  expect(factoryProfile(result.location)).toEqual(profile);
});
