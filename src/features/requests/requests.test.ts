import { describe, expect, it } from "vitest";
import { getBuyerRequests } from "@/server/queries";
import { createAvailabilityRequest } from "@/server/store";
import { buyer, snapshot, setupTestDatabase } from "@/server/test-db";
import { countByTab, inTab } from "./BuyerRequests";

setupTestDatabase();

describe("buyer requests", () => {
  it("lists the company's requests newest first with names, and counts by status", async () => {
    await createAvailabilityRequest(buyer, {
      supplierId: "s-sakarya-karton", materialId: "m-koli", qty: 2000, neededBy: "2026-12-23",
    });
    const data = await snapshot();
    const { requests } = getBuyerRequests(data);
    expect(requests[0]).toMatchObject({ supplierName: "Sakarya Karton", materialName: expect.stringContaining("koli"), unit: "koli" });
    expect(requests.every((r) => r.companyId === data.currentCompanyId)).toBe(true);
    const counts = countByTab(requests);
    expect(counts.all).toBe(requests.length);
    expect(counts.pending + counts.confirmed + counts.declined).toBe(counts.all);
    expect(inTab(requests, "declined").every((r) => r.status === "declined")).toBe(true);
  });
});
