import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useSupplierArea } from "@/features/supplier-area/SupplierContext";
import { useApi } from "@/lib/client";
import type { Dataset } from "@/domain/types";
import { getBuyerRequests, getOverview, getPortal, getSupplierDetail } from "@/server/queries";
import raw from "../../../data/dataset.json";
import NotificationTarget from "./NotificationTarget";

vi.mock("@/lib/client", () => ({ useApi: vi.fn() }));
vi.mock("@/features/supplier-area/SupplierContext", () => ({ useSupplierArea: vi.fn() }));

const seed = raw as Dataset;
function render(path: string, id: string, data?: unknown) {
  vi.mocked(useApi).mockReturnValue({ data, loading: false, error: null, reload: vi.fn() });
  return renderToStaticMarkup(createElement(NotificationTarget, { id, path }));
}

it("resolves the exact buyer answer and risk and handles stale links", () => {
  const requests = getBuyerRequests(seed);
  expect(render("/talepler", "ar-1", requests)).toContain("Reddedildi");
  expect(render("/talepler", "ar-3", requests)).toContain("Bu kayıt artık listede yok.");
  const overview = getOverview(seed);
  const row = overview.risks[1];
  const html = render("/uretici", row.orderId, overview);
  expect(html).toContain(row.supplierName);
  expect(html).toContain(row.materialName);
  expect(html).toContain('href="/assistant?');
  expect(html).toContain('id="uyarilar"');
});

it("keeps the selected supplier dispute actionable on its supplier page", () => {
  const id = "s-gebze-oluklu";
  const data = getSupplierDetail(seed, id);
  const dispute = data.disputes.find(d => d.status === "open")!;
  const html = render("/suppliers/" + id, dispute.id, data);
  expect(html).toContain('id="itirazlar"');
  expect(html).toContain("Kabul et");
  expect(html).toContain("Reddet");
});

it("opens a single incoming request with a reply form and a single dispute decision", () => {
  const supplierId = "s-inegol-ambalaj";
  const portal = getPortal({ ...seed, availabilityRequests: [{
    id: "other", supplierId, companyId: "c1", materialId: "m-koli", qty: 1500,
    neededBy: "2026-12-24", status: "pending", createdAt: seed.today,
  }] }, supplierId);
  portal.requests.push({ ...portal.requests[0], id: "new", qty: 2000 });
  portal.disputes.push({
    id: "decision", orderId: "po-65", status: "accepted", supplierId, text: "Teslimat kaydı", createdAt: seed.today,
  });
  vi.mocked(useSupplierArea).mockReturnValue({
    supplierId, portal, reload: vi.fn(), link: path => path, choose: vi.fn(), error: null, loading: false,
  });
  const html = render("/tedarikci/talepler", "new");
  expect(html).toContain("2.000 koli");
  expect(html).not.toContain("1.500 koli");
  expect(html).toContain("<form");
  expect(render("/tedarikci/itirazlar", "decision")).toContain("Kabul edildi");
});
