import { expect, it } from "vitest";
import { assignable, canEditMember, canManage, passwordError, validEmail, validName } from "./helpers";
import { fitsLogo, logoSize } from "./logo";
import { companyDetails, companyUpdate } from "./organization";
import { device } from "./Security";
import { pendingInvitations } from "./team-data";

it("allows only owners and admins to manage colleagues and protects ownership", () => {
  expect(assignable).toEqual(["admin", "manager", "member", "viewer"]);
  for (const role of ["owner", "admin"] as const) {
    expect(canManage(role)).toBe(true);
    expect(canEditMember(role, "u1", { userId: "u1", role: "admin" })).toBe(false);
    expect(canEditMember(role, "u1", { userId: "u2", role: "owner" })).toBe(false);
    expect(canEditMember(role, "u1", { userId: "u2", role: "member" })).toBe(true);
  }
  for (const role of ["member", "viewer", "manager", null] as const) {
    expect(canManage(role)).toBe(false);
    expect(canEditMember(role, "u1", { userId: "u2", role: "member" })).toBe(false);
  }
});

it("rejects blank names, invalid addresses and invalid password changes", () => {
  expect(validName("  ")).toBe(false);
  expect(validEmail("a@")).toBe(false);
  expect(validEmail(" a@example.test ")).toBe(true);
  const next = "x".repeat(8);
  expect(passwordError("", next, next)).toBeTruthy();
  expect(passwordError("x", "short", "short")).toBeTruthy();
  expect(passwordError(next, next, next)).toBeTruthy();
  expect(passwordError("x", next, "y")).toBeTruthy();
  expect(passwordError("x", next, next)).toBeNull();
});

it("preserves logo proportions, avoids upscaling and limits the entire encoded URL", () => {
  expect(logoSize(800, 400)).toEqual({ width: 256, height: 128 });
  expect(logoSize(300, 600)).toEqual({ width: 128, height: 256 });
  expect(logoSize(80, 80)).toEqual({ width: 80, height: 80 });
  const full = "data:image/png;base64,".padEnd(200 * 1024, "a");
  expect(fitsLogo(full)).toBe(true);
  expect(fitsLogo(full + "a")).toBe(false);
  expect(fitsLogo("data:,")).toBe(false);
});

it("reads organization additions and keeps read-only fields out of the form update", () => {
  const details = companyDetails({ city: "Bursa", taxNumber: "0000000000" });
  expect(details.taxNumber).toBe("0000000000");
  expect(companyUpdate(details, " Kutu A ", " İzmir ", null)).toEqual({ name: "Kutu A", city: "İzmir", logo: null });
  const meta = companyDetails({ metadata: JSON.stringify({ city: "Bursa", other: 1 }) });
  expect(companyUpdate(meta, "Kutu A", "İzmir", null)).toMatchObject({ metadata: { other: 1, city: "İzmir" } });
});

it("excludes cancelled and expired invitations and recognizes common device strings", () => {
  const invitation = { id: "i1", email: "a@example.test", status: "pending", role: "viewer", expiresAt: "2026-12-20" };
  expect(pendingInvitations([invitation, { ...invitation, status: "canceled" },
    { ...invitation, expiresAt: "2026-12-18" }], Date.parse("2026-12-19"))).toEqual([invitation]);
  expect(device("Windows Chrome/1 Safari/1 Edg/1")).toBe("Edge · Windows");
  expect(device("iPhone CriOS/1 Safari/1")).toBe("Chrome · iOS");
  expect(device()).toBe("Bilinmeyen cihaz");
});
