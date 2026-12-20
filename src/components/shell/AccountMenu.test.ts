import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useApi } from "@/lib/client";
import { AccountMenu, BuyerSector } from "./AccountMenu";

vi.mock("@/lib/client", () => ({ useApi: vi.fn() }));
vi.mock("@/features/session/SessionProvider", () => ({
  useMember: () => ({
    me: {
      user: { name: "Üye A" },
      organization: { kind: "buyer", name: "Üretici A", companyId: "c1" },
    },
  }),
}));

it("defers the buyer settings request until the menu opens", () => {
  vi.mocked(useApi).mockClear();
  expect(renderToStaticMarkup(createElement(AccountMenu))).toContain("Üretici A");
  expect(useApi).not.toHaveBeenCalled();
});

it("shows only a nonempty sector from the signed-in buyer's settings", () => {
  function render(id: string, sector: string) {
    vi.mocked(useApi).mockReturnValue({
      data: { company: { id, sector } }, loading: false, error: null, reload: vi.fn(),
    });
    return renderToStaticMarkup(createElement(BuyerSector, { companyId: "c1" }));
  }
  expect(render("c1", "Otomotiv yan sanayi")).toContain("Otomotiv yan sanayi");
  expect(render("c1", "Ambalaj")).toContain("Ambalaj");
  expect(render("c1", "  ")).toBe("");
  expect(render("c2", "Ambalaj")).toBe("");
  expect(useApi).toHaveBeenCalledWith("/api/settings");
});
