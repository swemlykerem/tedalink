import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import RegisterPage from "@/app/(auth)/kayit/page";
import LoginPage from "@/app/(auth)/giris/page";
import VerifyPage from "@/app/(auth)/eposta-dogrula/page";
import ForgotPage from "@/app/(auth)/sifremi-unuttum/page";
import ResetPage from "@/app/(auth)/sifre-yenile/page";
import { Register, SignIn, Verified, VerifyEmail } from "./Access";
import { Company, CompanyForm } from "./Company";
import { AccountList, SwitchAccount } from "./Examples";
import { GuestInvite, Invitation, InviteDetails } from "./Invitation";
import { ForgotPassword, ResetPassword } from "./Recovery";
import { copy } from "./messages";

vi.mock("next/server", () => ({ connection: async () => {} }));

const params = new URLSearchParams();
vi.mock("next/navigation", () => ({
  redirect: (path: string) => { throw new Error(path); },
  useSearchParams: () => params,
  useParams: () => ({ id: "i1" }),
}));

function render(page: ComponentType, query = "") {
  for (const key of Array.from(params.keys())) params.delete(key);
  new URLSearchParams(query).forEach((value, key) => params.set(key, value));
  return renderToStaticMarkup(createElement(page));
}

describe("auth pages", () => {
  it("closes all three forms in production and links to the example accounts", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SIGNUP_ENABLED", undefined);
    try {
      const login = renderToStaticMarkup(await LoginPage());
      expect(login).toContain('id="ornek"');
      expect(login.match(/Örnek hesapla dene/g)).toHaveLength(1);
      expect(login).not.toContain(copy.forgot);
      expect(login).not.toMatch(/\/kayit|sifremi-unuttum|Hesabın yok mu/);
      const guest = renderToStaticMarkup(createElement(GuestInvite, { path: "/davet/i1", canRegister: false }));
      expect(guest).not.toMatch(/\/kayit|hesap oluştur/);
      expect(renderToStaticMarkup(await VerifyPage())).not.toContain("/kayit");
      const registration = renderToStaticMarkup(await RegisterPage());
      expect(registration).toContain(copy.signupClosed.replace("'", "&#x27;"));
      expect(registration).toContain('href="/giris#ornek"');
      expect(registration.match(/<a /g)).toHaveLength(1);
      expect(registration).not.toContain("<form");
      for (const page of [ForgotPage, ResetPage]) {
        const html = renderToStaticMarkup(await page());
        expect(html).toContain(copy.resetClosed);
        expect(html).not.toContain("<form");
      }
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it.each([["production", "true"], ["development", "false"]] as const)(
    "keeps registration and both recovery forms available in %s when enabled", async (env, flag) => {
      vi.stubEnv("NODE_ENV", env);
      vi.stubEnv("SIGNUP_ENABLED", flag);
      try {
        const login = renderToStaticMarkup(await LoginPage());
        expect(login).toContain(copy.forgot);
        expect(login).toContain('href="/sifremi-unuttum');
        expect((await RegisterPage()).type).toBe(Register);
        expect((await ForgotPage()).type).toBe(ForgotPassword);
        expect((await ResetPage()).type).toBe(ResetPassword);
      } finally {
        vi.unstubAllEnvs();
      }
    },
  );

  it("shows sign-in, recovery and the example area even while accounts load", () => {
    const html = render(() => createElement(SignIn, { canRegister: true }), "sonra=%2Fdavet%2Fi1");
    expect(html).toMatch(/autocomplete="current-password"/i);
    expect(html).toContain(copy.show);
    expect(html).toContain("/sifremi-unuttum?sonra=%2Fdavet%2Fi1");
    expect(html).toContain("/kayit?sonra=%2Fdavet%2Fi1");
    expect(html).toContain('id="ornek"');
    expect(html).toContain(copy.examples);
    expect(html).toContain('role="status"');
  });

  it("puts the account type first and requests consent", () => {
    const html = render(Register);
    expect(html.indexOf(copy.buyer)).toBeLessThan(html.indexOf(copy.name));
    expect(html).toContain(copy.supplier);
    expect(html).toContain(copy.hint);
    expect(html).toContain('href="/kvkk"');
    expect(html).toContain('name="acceptTerms"');
  });

  it("handles verification with a missing address or an invalid callback", () => {
    const verify = () => createElement(VerifyEmail, { canRegister: true });
    expect(render(verify, "e=a%40example.invalid")).toContain("a@example.invalid");
    expect(render(verify)).toContain('name="email"');
    expect(render(Verified)).toContain(copy.verified);
    expect(render(Verified, "error=INVALID_TOKEN")).toContain(copy.invalidLink);
  });

  it("shows the reset form only with a token", () => {
    expect(render(ForgotPassword)).toContain(copy.request);
    expect(render(ResetPassword)).toContain(copy.invalidLink);
    expect(render(ResetPassword, "error=INVALID_TOKEN&token=x")).not.toContain('type="password"');
    expect(render(ResetPassword, "token=x").match(/type="password"/g)).toHaveLength(2);
  });

  it("loads the company and offers both forms of tax number and all provinces", () => {
    expect(render(Company)).toContain('role="status"');
    const html = renderToStaticMarkup(createElement(CompanyForm, { initial: "supplier" }));
    expect(html).toMatch(/<input[^>]*checked=""[^>]*value="supplier"/);
    expect(html).toContain("VKN");
    expect(html).toContain("TCKN");
    expect(html.match(/<option/g)).toHaveLength(82);
  });

  it("preserves guest invitations and translates the role", () => {
    expect(render(() => createElement(Invitation, { canRegister: true }))).toContain('role="status"');
    const guest = renderToStaticMarkup(createElement(GuestInvite, { path: "/davet/i1", canRegister: true }));
    expect(guest).toContain("/giris?sonra=%2Fdavet%2Fi1");
    expect(guest).toContain("/kayit?sonra=%2Fdavet%2Fi1");
    const details = renderToStaticMarkup(createElement(InviteDetails, { name: "A & B", role: "manager" }));
    expect(details).toContain("A &amp; B");
    expect(details).toContain(copy.roles.manager);
  });

  it.each(["", "hesap=s-b", "hesap=buyer&hesap=s-b", "hesap=%20buyer"])("redirects invalid selections (%s)", query => {
    expect(() => render(SwitchAccount, query)).toThrow("/giris#ornek");
  });

  it("offers just the two example links with their roles and actions", () => {
    expect(render(SwitchAccount, "hesap=buyer")).toContain(copy.switching);
    expect(render(SwitchAccount, "hesap=s-inegol-ambalaj")).toContain(copy.switching);
    expect(renderToStaticMarkup(createElement(AccountList, { accounts: [] }))).toContain(copy.noExamples);
    const html = renderToStaticMarkup(createElement(AccountList, { accounts: [
      { kind: "buyer", label: "A", account: "buyer" },
      { kind: "supplier", label: "B", account: "s-b" },
      { kind: "supplier", label: "İnegöl Ambalaj", account: "s-inegol-ambalaj" },
    ] }));
    expect(html).toContain("/demo/gecis?hesap=buyer");
    expect(html).toContain("/demo/gecis?hesap=s-inegol-ambalaj");
    expect(html).not.toContain("hesap=s-b");
    expect(html).toContain("A — Üretici");
    const [buyer, supplier] = html.split("</a>");
    expect(buyer).toContain("Otomotiv yan sanayi · Bursa");
    expect(supplier).not.toContain("Otomotiv yan sanayi");
    expect(html).toContain("İnegöl Ambalaj — Tedarikçi");
    expect(html).toContain(copy.tryBuyer);
    expect(html).toContain(copy.trySupplier);
  });
});
