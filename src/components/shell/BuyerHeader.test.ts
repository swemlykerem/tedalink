import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useApi } from "@/lib/client";
import { BuyerHeader } from "./BuyerHeader";

vi.mock("next/navigation", () => ({ usePathname: () => "/uretici", useRouter: vi.fn() }));
vi.mock("@/lib/client", () => ({ useApi: vi.fn() }));
vi.mock("./AccountMenu", () => ({ AccountMenu: () => null }));

it.each([[5, 4], [6, 2]])("counts the %i risks independently of the %i KPI alerts", (risks, alerts) => {
  vi.mocked(useApi).mockReturnValue({
    data: { risks: Array(risks), alerts: Array(alerts) }, loading: false, error: null, reload: vi.fn(),
  });
  const html = renderToStaticMarkup(createElement(BuyerHeader));
  expect(useApi).toHaveBeenCalledWith("/api/overview");
  expect(html).toContain("Uyarılar<span");
  expect(html).toContain(`>${risks}</span></a>`);
});
