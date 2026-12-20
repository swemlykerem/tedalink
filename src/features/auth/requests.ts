import { authClient } from "@/lib/auth-client";
import { apiJson, ApiRequestError } from "@/lib/client";
import type { DemoSessionBody, MeResponse, OnboardingBody, OrganizationKind } from "@/lib/session-types";
import { home, localPath, withReturn } from "./navigation";
import { authError, errors } from "./messages";
import { companyIssue, registrationIssue, resetIssue, validEmail } from "./validation";

export const field = (data: FormData, key: string) => String(data.get(key) ?? "");
const accountKind = (data: FormData) => data.get("kind") === "supplier" ? "supplier" : "buyer";
const kindKey = "portal.registration.kind";

export function rememberedKind(): OrganizationKind {
  try {
    return localStorage.getItem(kindKey) === "supplier" ? "supplier" : "buyer";
  } catch {
    return "buyer";
  }
}

export async function register(data: FormData, next: string | null) {
  const name = field(data, "name").trim();
  const email = field(data, "email").trim();
  const password = field(data, "password");
  const issue = registrationIssue(name, email, password, data.has("acceptTerms"));
  if (issue) return errors[issue];
  const { error } = await authClient.signUp.email({
    name, email, password, callbackURL: withReturn("/eposta-dogrulandi", next),
  });
  if (error) return authError(error);
  try {
    localStorage.setItem(kindKey, accountKind(data));
  } catch {
    // Storage may be disabled. The user can still choose the kind on the company form.
  }
  window.location.replace(withReturn("/eposta-dogrula?e=" + encodeURIComponent(email), next));
}

export async function signIn(data: FormData, next: string | null, unverified: (email: string) => void) {
  const email = field(data, "email").trim();
  const password = field(data, "password");
  if (!validEmail(email)) return errors.email;
  if (!password) return errors.password;
  const { error } = await authClient.signIn.email({ email, password });
  if (error) {
    if (error.code === "EMAIL_NOT_VERIFIED") unverified(email);
    return error.status === 401 && !error.code ? errors.credentials : authError(error);
  }
  // Start a fresh document so that prefetched pages from a previous session cannot be reused.
  window.location.replace(localPath(next) ?? home(await apiJson<MeResponse>("/api/me")));
}

export async function sendLink(purpose: "verify" | "reset", email: string, next: string | null) {
  if (!validEmail(email)) return errors.email;
  const { error } = purpose === "verify"
    ? await authClient.sendVerificationEmail({ email, callbackURL: withReturn("/eposta-dogrulandi", next) })
    : await authClient.requestPasswordReset({ email, redirectTo: withReturn("/sifre-yenile", next) });
  if (error) return authError(error);
}

export async function resetPassword(token: string, data: FormData) {
  const newPassword = field(data, "password");
  const issue = resetIssue(newPassword, field(data, "repeat"));
  if (issue) return { error: errors[issue] };
  const { error } = await authClient.resetPassword({ token, newPassword });
  if (error?.code === "INVALID_TOKEN" || error?.code === "TOKEN_EXPIRED") return { expired: true };
  return error ? { error: authError(error) } : { saved: true };
}

export async function onboard(data: FormData) {
  const body: OnboardingBody = {
    kind: accountKind(data),
    companyName: field(data, "companyName").trim(),
    taxNumber: field(data, "taxNumber").trim(),
    city: field(data, "city"),
    acceptTerms: data.has("acceptTerms"),
  };
  const issue = companyIssue(body);
  if (issue) return errors[issue];
  let me: MeResponse;
  try {
    me = await apiJson<MeResponse>("/api/onboarding", { body });
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 400) return error.message;
    throw error;
  }
  try {
    localStorage.removeItem(kindKey);
  } catch {
    // Storage is optional.
  }
  window.location.replace(home(me));
}

export type Example = { account: string; label: string; kind: OrganizationKind };

export async function examples(): Promise<Example[] | null> {
  try {
    return (await apiJson<{ accounts: Example[] }>("/api/demo/accounts")).accounts;
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return null;
    throw error;
  }
}

export async function switchAccount(account: string, next: string | null) {
  const body: DemoSessionBody = { account };
  const me = await apiJson<MeResponse>("/api/demo/session", { body });
  return localPath(next) ?? home(me);
}
