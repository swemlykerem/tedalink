import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { apiJson } from "@/lib/client";
import { config, proxy } from "@/proxy";
import { home, localPath, withReturn } from "./navigation";

describe("return paths", () => {
  it.each([null, "", "https://outside.invalid", "//outside.invalid", "/\\outside.invalid",
    "/\t/outside.invalid", "/%2Foutside.invalid", "/%5coutside.invalid", "/a/..//outside.invalid",
    "/%2e%2e//outside.invalid", "javascript:alert(1)"])("rejects %s", (value) => {
    expect(localPath(value)).toBeNull();
    expect(withReturn("/giris", value)).toBe("/giris");
  });

  it("preserves nested queries and anchors through verification", () => {
    const path = "/davet/abc?etiket=a%26b#onay";
    const url = new URL(withReturn("/eposta-dogrula?e=a%40b.invalid", path), "https://portal.invalid");
    expect(url.searchParams.get("sonra")).toBe(path);
    expect(url.searchParams.get("e")).toBe("a@b.invalid");
  });

  it("selects home by active company", () => {
    const org = { id: "1", name: "A", companyId: null, supplierId: null, logo: null, isDemo: false };
    expect(home({ organization: null })).toBe("/firma-olustur");
    expect(home({ organization: { ...org, kind: "buyer" } })).toBe("/uretici");
    expect(home({ organization: { ...org, kind: "supplier" } })).toBe("/tedarikci");
  });
});

describe("page protection", () => {
  it.each(["/uretici", "/malzemeler", "/malzeme/a", "/assistant", "/talepler", "/deliveries",
    "/suppliers", "/suppliers/1", "/sepet", "/settings", "/tedarikci", "/tedarikci/puan",
    "/hesabim", "/hesabim/firma", "/firma-olustur"])("protects %s", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(true);
  });

  it.each(["/", "/giris", "/kayit", "/eposta-dogrula", "/eposta-dogrulandi", "/sifremi-unuttum",
    "/sifre-yenile", "/davet/a", "/demo/gecis", "/yardim", "/kvkk", "/api/me", "/favicon.ico",
    "/_next/static/a.css", "/_next/image"])("leaves %s public", (url) => {
    expect(unstable_doesMiddlewareMatch({ config, url })).toBe(false);
  });

  it("keeps the original query and recognizes both cookie names", () => {
    const path = "/suppliers/abc?q=a%20b&x=1";
    const url = "https://portal.invalid" + path;
    const redirect = new URL(proxy(new NextRequest(url)).headers.get("location")!);
    expect(redirect.pathname).toBe("/giris");
    expect(redirect.searchParams.get("sonra")).toBe(path);
    for (const prefix of ["", "__Secure-"]) {
      const headers = { cookie: prefix + "better-auth.session_token=present" };
      expect(proxy(new NextRequest(url, { headers })).headers.get("location")).toBeNull();
    }
  });
});

describe("expired sessions", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("redirects on browser API 401s, retains the error and avoids a sign-in loop", async () => {
    const location = { pathname: "/tedarikci", search: "?q=1", hash: "#liste", replace: vi.fn() };
    vi.stubGlobal("window", { location });
    vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 401 })));
    await expect(apiJson("/api/me")).rejects.toMatchObject({ status: 401 });
    expect(location.replace).toHaveBeenCalledWith("/giris?sonra=%2Ftedarikci%3Fq%3D1%23liste");
    location.pathname = "/giris";
    await expect(apiJson("/api/me")).rejects.toMatchObject({ status: 401 });
    expect(location.replace).toHaveBeenCalledTimes(1);
  });
});
