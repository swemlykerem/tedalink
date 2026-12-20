import type { MeResponse } from "@/lib/session-types";

export function localPath(value: string | null): string | null {
  if (!value?.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  if (/[\p{Cc}]/u.test(value)) return null;
  // Normalizing dot segments can expose a second leading slash.
  const url = new URL(value, "https://portal.invalid");
  if (/^\/(?:\/|%2f|%5c)/i.test(url.pathname)) return null;
  return url.pathname + url.search + url.hash;
}

export function withReturn(path: string, next: string | null) {
  const safe = localPath(next);
  if (!safe) return path;
  return path + (path.includes("?") ? "&" : "?") + "sonra=" + encodeURIComponent(safe);
}

export function home({ organization }: Pick<MeResponse, "organization">) {
  if (!organization) return "/firma-olustur";
  return organization.kind === "buyer" ? "/uretici" : "/tedarikci";
}
