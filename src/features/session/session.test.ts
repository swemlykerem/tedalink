import { afterEach, expect, it, vi } from "vitest";
import { supplierInbox } from "@/features/store/requests";
import { link } from "@/features/supplier-area/SupplierContext";
import { destination, loadSession, type MemberSession } from "./session";

const me: MemberSession = {
  today: "2026-12-20", role: "member",
  user: { id: "u1", name: "Üye A", email: "a@example.test", emailVerified: true, image: null },
  organization: { id: "o1", name: "Kutu A", kind: "supplier", supplierId: "s1", companyId: null, logo: null, isDemo: false },
};

afterEach(() => vi.unstubAllGlobals());

it("distinguishes authentication, onboarding and failures without a fallback identity", async () => {
  const fetch = vi.fn()
    .mockResolvedValueOnce(Response.json({}, { status: 401 }))
    .mockResolvedValueOnce(Response.json({ ...me, organization: null, role: null }))
    .mockResolvedValueOnce(Response.json(me))
    .mockResolvedValueOnce(Response.json({}, { status: 500 }))
    .mockRejectedValueOnce(new Error("offline"));
  vi.stubGlobal("fetch", fetch);
  expect(await loadSession()).toEqual({ status: "signedOut" });
  expect((await loadSession()).status).toBe("noCompany");
  expect(await loadSession()).toEqual({ status: "signedIn", me });
  expect((await loadSession()).status).toBe("error");
  expect((await loadSession()).status).toBe("error");
  expect(fetch).toHaveBeenCalledWith("/api/me", expect.objectContaining({ cache: "no-store" }));
});

it("keeps help public and sends each company to its own area", () => {
  const supplier = { status: "signedIn", me } as const;
  const buyer = { status: "signedIn", me: { ...me, organization: { ...me.organization, kind: "buyer" } } } as const;
  for (const path of ["/kvkk", "/yardim"]) {
    expect(destination({ status: "signedOut" }, "buyer", path)).toBeNull();
    expect(destination(supplier, "buyer", path)).toBeNull();
  }
  expect(destination({ status: "signedOut" }, "account", "/hesabim")).toBe("/giris");
  expect(destination({ status: "noCompany", me: { ...me, organization: null } }, "buyer", "/uretici")).toBe("/firma-olustur");
  expect(destination(supplier, "buyer", "/talepler")).toBe("/tedarikci");
  expect(destination(buyer, "supplier", "/tedarikci")).toBe("/uretici");
  expect(destination(supplier, "account", "/hesabim/ayarlar")).toBe("/hesabim");
  expect(destination(buyer, "account", "/hesabim/ayarlar")).toBeNull();
  expect(destination(supplier, "account", "/hesabim/ekip")).toBeNull();
});

it("preserves plain paths and encodes the account only at the example transition", () => {
  expect(link("/tedarikci/puan#dayanak")).toBe("/tedarikci/puan#dayanak");
  expect(supplierInbox("s1&sonra=x")).toBe("/demo/gecis?hesap=s1%26sonra%3Dx&sonra=/tedarikci/talepler");
});
