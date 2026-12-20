import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useNotifications } from "@/features/notifications/useNotifications";
import { BuyerHeader } from "./BuyerHeader";
import { SupplierHeader } from "./SupplierHeader";

vi.mock("next/navigation", () => ({ usePathname: () => "/uretici", useRouter: vi.fn() }));
vi.mock("@/features/notifications/useNotifications", () => ({ useNotifications: vi.fn() }));
vi.mock("@/features/supplier-area/SupplierContext", () => ({
  useSupplierArea: () => ({ link: (href: string) => href, portal: null }),
}));
vi.mock("./AccountMenu", () => ({ AccountMenu: () => null }));

it.each([BuyerHeader, SupplierHeader])("counts only unread items in %s", Header => {
  const item = {
    id: "request:1", kind: "request" as const, text: "Yeni talep", time: "5 dk önce",
    href: "/tedarikci/talepler?bildirim=1", historical: false, unread: true,
  };
  vi.mocked(useNotifications).mockReturnValue({
    items: [item, { ...item, id: "request:2", unread: false }], failed: false, mark: vi.fn(), reload: vi.fn(),
  });
  const html = renderToStaticMarkup(createElement(Header));
  expect(html).toContain("1 okunmamış uyarı");
  expect(html).toContain('href="/tedarikci/talepler?bildirim=1"');
  expect(html).toContain("5 dk önce");
  expect(html).toContain("Tümünü okundu say");
  expect(html).not.toContain('href="/uretici#uyarilar"');
});

it.each([["empty", "Henüz uyarın yok."], ["error", "Tekrar dene"]])("renders the %s panel", (state, label) => {
  vi.mocked(useNotifications).mockReturnValue({ items: [], failed: state === "error", mark: vi.fn(), reload: vi.fn() });
  const html = renderToStaticMarkup(createElement(BuyerHeader));
  expect(html).toContain(label);
  expect(html).toContain("0 okunmamış uyarı");
});
