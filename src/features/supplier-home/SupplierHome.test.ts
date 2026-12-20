import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import type { Dataset } from "@/domain/types";
import type { PortalResponse } from "@/lib/api-types";
import { getPortal } from "@/server/queries";
import seed from "../../../data/dataset.json";
import { SupplierHome } from "./SupplierHome";

function home(portal: PortalResponse) {
  return renderToStaticMarkup(createElement(SupplierHome, { portal, link: path => path }));
}

function tile(html: string) {
  return html.split("Zamanında teslim</dt>")[1].split("<dl>")[0];
}

it("shows the raw delivery rate even when the network score is hidden", () => {
  const portal = getPortal(structuredClone(seed) as Dataset, "s-izmir-paket");
  const html = home(portal);
  expect(portal.networkScore.score).toBeNull();
  expect(html).toContain("Ağ puanın en az 3 alıcı olunca görünür");
  expect(tile(html)).toContain("%85");
  expect(tile(html)).toContain("13 teslimat");
});

it("shows both the network score and raw delivery rate for İnegöl Ambalaj", () => {
  const portal = getPortal(structuredClone(seed) as Dataset, "s-inegol-ambalaj");
  const html = home(portal);
  expect(html).toContain('href="/tedarikci/siparisler"');
  expect(html).toContain("Siparişler");
  expect(html).toMatch(/>96<span[^>]*> \/ 100/);
  expect(html).toContain("3 alıcının 41 teslimatından");
  expect(tile(html)).toContain("%95");
  expect(tile(html)).toContain("41 teslimat");
});

it("counts completed deliveries across buyers, including a real zero rate", () => {
  const portal = getPortal(structuredClone(seed) as Dataset, "s-inegol-ambalaj");
  const row = portal.scoreBasis[0];
  portal.scoreBasis = [
    { ...row, companyName: "Alıcı A", lateDays: 0 },
    { ...row, companyName: "Alıcı B", lateDays: 1 },
    { ...row, deliveryDate: null },
    { ...row, supplierId: "another" },
  ];
  expect(tile(home(portal))).toContain("%50");
  expect(tile(home(portal))).toContain("2 teslimat");
  portal.scoreBasis = [{ ...row, lateDays: 1 }];
  expect(tile(home(portal))).toContain("%0");
  portal.scoreBasis = [];
  expect(tile(home(portal))).toContain("—");
});
