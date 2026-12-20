import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { useApi } from "@/lib/client";
import { SupplierProvider, useSupplierArea } from "./SupplierContext";

vi.mock("@/lib/client", () => ({ useApi: vi.fn() }));
vi.mock("@/features/session/SessionProvider", () => ({
  useMember: () => ({ me: { organization: { supplierId: "s2" } } }),
}));

function Consumer() {
  const { supplierId, portal, link } = useSupplierArea();
  return createElement("a", { href: link("/tedarikci/talepler") }, supplierId, portal?.supplier.name);
}

it("uses the session supplier, rejects mismatched portal data and keeps paths plain", () => {
  const render = (id: string) => {
    vi.mocked(useApi).mockReturnValue({
      data: { supplier: { id, name: "Kutu A" } }, loading: false, error: null, reload: vi.fn(),
    });
    return renderToStaticMarkup(createElement(SupplierProvider, null, createElement(Consumer)));
  };
  expect(render("s1")).toBe('<a href="/tedarikci/talepler">s2</a>');
  expect(render("s2")).toContain("Kutu A");
  expect(useApi).toHaveBeenCalledWith("/api/portal");
});
