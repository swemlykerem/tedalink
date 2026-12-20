import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { answerInvite, loadInvite } from "./Invitation";
import { authError, copy, errors } from "./messages";
import { examples, onboard, register, rememberedKind, resetPassword, sendLink, signIn, switchAccount } from "./requests";

// Better Auth captures fetch when createAuthClient runs.
const mockFetch = vi.hoisted(() => {
  const request = vi.fn<typeof fetch>();
  vi.stubGlobal("fetch", request);
  return request;
});

const replace = vi.fn();
const email = "a+b@example.invalid";
const password = "a".repeat(8);

function form(values: Record<string, string>) {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
}

function answer(body: unknown, status = 200) {
  mockFetch.mockResolvedValueOnce(Response.json(body, { status }));
}

beforeEach(() => {
  mockFetch.mockReset();
  replace.mockReset();
  vi.stubGlobal("fetch", mockFetch);
  vi.stubGlobal("window", { location: { replace, pathname: "/giris" } });
  const storage = new Map();
  vi.stubGlobal("localStorage", {
    setItem: storage.set.bind(storage), getItem: storage.get.bind(storage), removeItem: storage.delete.bind(storage),
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("Better Auth requests", () => {
  it("preserves an invitation through registration without sending company fields", async () => {
    const data = form({ name: " A ", email, password, kind: "supplier" });
    expect(await register(data, null)).toBe(errors.consent);
    expect(mockFetch).not.toHaveBeenCalled();
    data.set("acceptTerms", "on");
    answer({ token: null });
    await register(data, "/davet/1");
    const [url, init] = mockFetch.mock.calls[0];
    expect(String(url)).toMatch(/\/api\/auth\/sign-up\/email$/);
    expect(JSON.parse(String(init?.body))).toEqual({
      name: "A", email, password, callbackURL: "/eposta-dogrulandi?sonra=%2Fdavet%2F1",
    });
    expect(rememberedKind()).toBe("supplier");
    expect(replace).toHaveBeenCalledWith("/eposta-dogrula?e=a%2Bb%40example.invalid&sonra=%2Fdavet%2F1");
  });

  it("uses only a local return path and otherwise reads the current company", async () => {
    answer({ redirect: false });
    answer({ organization: { kind: "buyer" } });
    await signIn(form({ email, password }), "//outside.invalid", vi.fn());
    expect(mockFetch.mock.calls[1][0]).toBe("/api/me");
    expect(replace).toHaveBeenCalledWith("/uretici");
    answer({ redirect: false });
    await signIn(form({ email, password }), "/davet/1", vi.fn());
    expect(replace).toHaveBeenLastCalledWith("/davet/1");
    expect(mockFetch).toHaveBeenCalledTimes(3);
  });

  it.each([
    [401, "INVALID_EMAIL_OR_PASSWORD", errors.credentials],
    [403, "EMAIL_NOT_VERIFIED", errors.unverified],
    [429, "TOO_MANY_REQUESTS", errors.rate],
    [500, "UNKNOWN", errors.generic],
  ] as const)("localizes %s and offers verification only when appropriate", async (status, code, message) => {
    const offer = vi.fn();
    answer({ code }, status);
    expect(await signIn(form({ email, password }), null, offer)).toBe(message);
    expect(offer.mock.calls).toEqual(status === 403 ? [[email]] : []);
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows the mail and reset errors instead of confirming success", async () => {
    answer({ code: "MAIL_DISABLED" }, 403);
    expect(await sendLink("verify", email, null)).toBe(errors.mailDisabled);
    answer({ code: "RESET_DISABLED" }, 403);
    expect(await resetPassword("t", form({ password, repeat: password }))).toEqual({ error: copy.resetClosed });
  });

  it("carries the invitation through both mail callbacks and handles resend limits", async () => {
    answer({}, 429);
    expect(await sendLink("verify", email, "/davet/i1")).toBe(errors.rate);
    answer({ status: true });
    expect(await sendLink("reset", email, "/davet/i1")).toBeUndefined();
    const [[verifyUrl, verifyInit], [resetUrl, resetInit]] = mockFetch.mock.calls;
    expect(String(verifyUrl)).toContain("/send-verification-email");
    expect(JSON.parse(String(verifyInit?.body))).toEqual({ email, callbackURL: "/eposta-dogrulandi?sonra=%2Fdavet%2Fi1" });
    expect(String(resetUrl)).toContain("/request-password-reset");
    expect(JSON.parse(String(resetInit?.body))).toEqual({ email, redirectTo: "/sifre-yenile?sonra=%2Fdavet%2Fi1" });
  });

  it("checks confirmation before resetting and distinguishes expired links", async () => {
    const data = form({ password, repeat: "b".repeat(8) });
    expect(await resetPassword("t", data)).toEqual({ error: errors.mismatch });
    expect(mockFetch).not.toHaveBeenCalled();
    data.set("repeat", password);
    answer({ code: "INVALID_TOKEN" }, 400);
    expect(await resetPassword("t", data)).toEqual({ expired: true });
    answer({ status: true });
    expect(await resetPassword("t", data)).toEqual({ saved: true });
    const [url, init] = mockFetch.mock.calls[1];
    expect(String(url)).toContain("/reset-password");
    expect(JSON.parse(String(init?.body))).toEqual({ token: "t", newPassword: password });
  });

  it("loads an invitation only for its recipient", async () => {
    answer({}, 401);
    expect(await loadInvite("i1")).toEqual({ state: "guest" });
    expect(String(mockFetch.mock.calls[0][0])).toContain("/organization/get-invitation?id=i1");
    answer({ code: "INVITATION_NOT_FOUND" }, 400);
    expect(await loadInvite("i1")).toMatchObject({ state: "error", message: copy.unavailable });
    answer({ organizationName: "A", role: "manager" });
    expect(await loadInvite("i1")).toEqual({ state: "pending", organizationName: "A", role: "manager" });
    expect(authError({ code: "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION" })).toBe(copy.wrongUser);
  });

  it("sends the recipient's decision and handles session changes", async () => {
    answer({}, 401);
    expect(await answerInvite("i1", "accept")).toEqual({ state: "guest" });
    answer({ code: "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION" }, 403);
    expect(await answerInvite("i1", "accept")).toMatchObject({ recovery: "verify" });
    answer({});
    expect(await answerInvite("i1", "accept")).toEqual({ state: "accepted" });
    answer({});
    expect(await answerInvite("i2", "decline")).toEqual({ state: "declined" });
    expect(String(mockFetch.mock.calls[2][0])).toContain("/organization/accept-invitation");
    expect(String(mockFetch.mock.calls[3][0])).toContain("/organization/reject-invitation");
    expect(JSON.parse(String(mockFetch.mock.calls[3][1]?.body))).toEqual({ invitationId: "i2" });
  });
});

describe("company API", () => {
  const company = { kind: "supplier", companyName: "A", taxNumber: "0192847567", city: "İzmir" };
  it("validates before sending, preserves the leading zero and uses the returned kind", async () => {
    const data = form(company);
    expect(await onboard(data)).toBe(errors.consent);
    expect(mockFetch).not.toHaveBeenCalled();
    data.set("acceptTerms", "on");
    answer({ error: errors.tax }, 400);
    expect(await onboard(data)).toBe(errors.tax);
    expect(replace).not.toHaveBeenCalled();
    answer({ organization: { kind: "supplier" } });
    await onboard(data);
    expect(mockFetch).toHaveBeenCalledWith("/api/onboarding", expect.objectContaining({
      body: JSON.stringify({ ...company, acceptTerms: true }), method: "POST",
    }));
    expect(replace).toHaveBeenCalledWith("/tedarikci");
  });

  it("distinguishes disabled accounts from empty results and temporary failures", async () => {
    answer({}, 404);
    expect(await examples()).toBeNull();
    answer({ accounts: [] });
    expect(await examples()).toEqual([]);
    answer({}, 503);
    await expect(examples()).rejects.toMatchObject({ status: 503 });
  });

  it("posts one selected account and validates the destination", async () => {
    answer({ organization: { kind: "supplier" } });
    expect(await switchAccount("s-a", "/tedarikci/puan")).toBe("/tedarikci/puan");
    expect(mockFetch).toHaveBeenCalledWith("/api/demo/session", expect.objectContaining({
      body: JSON.stringify({ account: "s-a" }), method: "POST",
    }));
    answer({ organization: { kind: "buyer" } });
    expect(await switchAccount("buyer", "/\\outside.invalid")).toBe("/uretici");
  });
});
