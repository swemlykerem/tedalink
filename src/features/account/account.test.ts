import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import SettingsPage from "@/app/(hesap)/hesabim/ayarlar/page";
import { AccountMenu } from "@/components/shell/AccountMenu";
import { PublicHeader } from "@/components/shell/SessionShell";
import { useMember } from "@/features/session/SessionProvider";
import type { MemberSession } from "@/features/session/session";
import { useApi } from "@/lib/client";
import { AccountHome, AccountLayout } from "./AccountLayout";
import { CompanyForm } from "./Company";
import { companyDetails } from "./organization";
import { Profile } from "./Profile";
import { MemberRow, Team } from "./Team";
import { StorePreview } from "./Visibility";

vi.mock("@/features/session/SessionProvider", () => ({ useMember: vi.fn() }));
vi.mock("@/lib/client", () => ({ useApi: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/hesabim", useRouter: () => ({}) }));

function signIn(role: MemberSession["role"], kind: "buyer" | "supplier" = "buyer", isDemo = false) {
  const me: MemberSession = {
    today: "2026-12-20", role,
    organization: { id: "o1", kind, name: "Kutu A", companyId: "c1", supplierId: null, isDemo, logo: null },
    user: { id: "u1", name: "Üye A", email: "a@example.test", image: null, emailVerified: true },
  };
  vi.mocked(useMember).mockReturnValue({ status: "signedIn", me, reload: vi.fn(), update: vi.fn() });
}

beforeEach(() => signIn("admin"));

it("shows public links and restricts example account switching to example companies", () => {
  const signedOut = renderToStaticMarkup(createElement(PublicHeader, { onboarding: false }));
  expect(signedOut).toContain('href="/giris"');
  expect(signedOut).toContain('href="/kayit"');
  const menu = renderToStaticMarkup(createElement(AccountMenu));
  for (const text of ["Üye A", "Kutu A", "Hesabım", "Ekip", "Çıkış yap"]) expect(menu).toContain(text);
  expect(menu).not.toContain("Örnek şirket");
  expect(menu).not.toContain("/demo/gecis");
  signIn("admin", "buyer", true);
  const buyer = renderToStaticMarkup(createElement(AccountMenu));
  expect(buyer).toContain('href="/demo/gecis?hesap=s-inegol-ambalaj"');
  expect(buyer).toContain("Tedarikçi hesabına geç: İnegöl Ambalaj");
  expect(buyer).not.toContain("/giris#ornek");
  signIn("admin", "supplier", true);
  const supplier = renderToStaticMarkup(createElement(AccountMenu));
  expect(supplier).toContain('href="/demo/gecis?hesap=buyer"');
  expect(supplier).toContain("Alıcı hesabına geç: Nilüfer Metal Parça A.Ş.");
  signIn("admin", "supplier");
  expect(renderToStaticMarkup(createElement(AccountMenu))).not.toContain("/demo/gecis");
});

it("routes tiles and navigation according to company kind", () => {
  const render = () => renderToStaticMarkup(createElement(AccountLayout, null, createElement(AccountHome)));
  const buyer = render();
  for (const path of ["/hesabim/ayarlar", "/deliveries", "/talepler", "/hesabim/guvenlik"]) expect(buyer).toContain(path);
  signIn("member", "supplier");
  const supplier = render();
  expect(supplier).toContain("/tedarikci/kapasite");
  expect(supplier).toContain("/tedarikci/talepler");
  expect(supplier).not.toContain("/hesabim/ayarlar");
});

it("shows the reset confirmation entry only to managers of example companies", () => {
  vi.mocked(useApi).mockReturnValue({
    loading: false, error: null, reload: vi.fn(),
    data: {
      company: { name: "Üretici A", sector: "Otomotiv yan sanayi", location: { city: "Bursa" }, downtimeCostPerDayTry: 100 },
      aiAvailable: false, aiSpentUsd: 0, aiCapUsd: 10, networkMinBuyers: 3,
    },
  });
  const render = () => renderToStaticMarkup(createElement(SettingsPage));
  expect(render()).toMatch(/Üretici A<span[^>]*>Otomotiv yan sanayi<\/span>/);
  expect(render()).not.toContain("Örnek verileri yeniden yükle");
  signIn("owner", "buyer", true);
  expect(render()).toContain("Örnek verileri yeniden yükle");
  signIn("viewer", "buyer", true);
  expect(render()).not.toContain("Örnek verileri yeniden yükle");
  expect(render()).not.toContain("Kaydet");
  expect(render()).toContain("/kvkk");
});

it("keeps email and company identifiers read-only and restricts company and invite controls", () => {
  const company = () => renderToStaticMarkup(createElement(CompanyForm, { details: companyDetails({ city: "Bursa", taxNumber: "0000000000" }) }));
  expect(company()).toContain('type="file"');
  expect(company()).toMatch(/readOnly="" value="0000000000"/i);
  expect(renderToStaticMarkup(createElement(Profile))).toMatch(/readOnly="" value="a@example.test"/i);
  expect(renderToStaticMarkup(createElement(Team))).toContain("Davet gönder");
  signIn("manager");
  expect(company()).not.toContain('type="file"');
  expect(company()).not.toContain("Kaydet");
  expect(renderToStaticMarkup(createElement(Team))).not.toContain("Davet gönder");
});

it("renders no ownership controls even for an admin", () => {
  const row = (role: string) => renderToStaticMarkup(createElement(MemberRow, {
    member: { id: "m1", userId: "u2", user: { name: "Üye B", email: "b@example.test" }, role },
    busy: false, save: vi.fn(), remove: vi.fn(),
  }));
  expect(row("owner")).toContain("Şirket sahibi");
  expect(row("owner")).not.toContain("Ekipten çıkar");
  expect(row("owner")).not.toContain("select");
  expect(row("viewer")).toContain("Ekipten çıkar");
  expect(row("viewer")).not.toContain("Şirket sahibi");
});

it("renders only public supplier fields, including the withheld score state", () => {
  const preview = (score: number | null) => renderToStaticMarkup(createElement(StorePreview, {
    supplier: { name: "Kutu A", id: "private-id", categories: ["packaging"], isSoleProprietorship: true,
      companyType: "subcontractor", location: { city: "Bursa", lat: 40, lon: 29 } }, score,
  }));
  const html = preview(87);
  for (const label of ["Kutu A", "Bursa", "Fason işleyici", "Ambalaj", "87"]) expect(html).toContain(label);
  expect(html).not.toContain("private-id");
  expect(preview(null)).toContain("Puan için yeterli veri yok");
});
