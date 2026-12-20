import { z } from "zod";
import type { MemberRole } from "@/lib/session-types";

export const kindLabel = { buyer: "Üretici", supplier: "Tedarikçi" };
export const roles: Record<MemberRole, string> = {
  owner: "Şirket sahibi", admin: "Yönetici", manager: "Müdür", member: "Uzman", viewer: "İzleyici",
};
export const assignable = ["admin", "manager", "member", "viewer"] as const;
export type Assignable = typeof assignable[number];
export const canManage = (role: MemberRole | null) => role === "owner" || role === "admin";

export function canEditMember(role: MemberRole | null, self: string, member: { userId: string; role: string }) {
  return canManage(role) && member.userId !== self && assignable.some((value) => member.role === value);
}

export const validEmail = (value: string) => z.email().safeParse(value.trim()).success;
export const validName = (value: string) => value.trim().length > 0;
export function passwordError(current: string, next: string, repeat: string) {
  if (!current) return "Mevcut şifreni gir.";
  if (next.length < 8 || next.length > 128) return "Yeni şifren 8 ile 128 karakter arasında olmalı.";
  if (current === next) return "Mevcut şifrenden farklı bir şifre seç.";
  if (next !== repeat) return "Yeni şifreler eşleşmiyor.";
  return null;
}
