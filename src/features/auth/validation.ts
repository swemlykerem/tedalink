import { z } from "zod";
import type { OnboardingBody } from "@/lib/session-types";

export const provinces = [
  "Adana", "Adıyaman", "Afyonkarahisar", "Ağrı", "Aksaray", "Amasya", "Ankara", "Antalya",
  "Ardahan", "Artvin", "Aydın", "Balıkesir", "Bartın", "Batman", "Bayburt", "Bilecik", "Bingöl",
  "Bitlis", "Bolu", "Burdur", "Bursa", "Çanakkale", "Çankırı", "Çorum", "Denizli", "Diyarbakır",
  "Düzce", "Edirne", "Elazığ", "Erzincan", "Erzurum", "Eskişehir", "Gaziantep", "Giresun",
  "Gümüşhane", "Hakkari", "Hatay", "Iğdır", "Isparta", "İstanbul", "İzmir", "Kahramanmaraş",
  "Karabük", "Karaman", "Kars", "Kastamonu", "Kayseri", "Kilis", "Kırıkkale", "Kırklareli",
  "Kırşehir", "Kocaeli", "Konya", "Kütahya", "Malatya", "Manisa", "Mardin", "Mersin", "Muğla",
  "Muş", "Nevşehir", "Niğde", "Ordu", "Osmaniye", "Rize", "Sakarya", "Samsun", "Siirt", "Sinop",
  "Sivas", "Şanlıurfa", "Şırnak", "Tekirdağ", "Tokat", "Trabzon", "Tunceli", "Uşak", "Van",
  "Yalova", "Yozgat", "Zonguldak",
];

export function validTaxNumber(value: string): boolean {
  if (!/^\d{10,11}$/.test(value)) return false;
  const digits = Array.from(value, Number);
  if (digits.length === 10) {
    let sum = 0;
    for (let i = 0; i < 9; i++) {
      const weight = 9 - i;
      const shifted = (digits[i] + weight) % 10;
      // A nonzero multiple of nine contributes nine, not zero.
      if (shifted) sum += (shifted * 2 ** weight) % 9 || 9;
    }
    return (sum + digits[9]) % 10 === 0;
  }

  if (digits[0] === 0) return false;
  const odd = digits[0] + digits[2] + digits[4] + digits[6] + digits[8];
  const even = digits[1] + digits[3] + digits[5] + digits[7];
  return (7 * odd - even + 40) % 10 === digits[9]
    && (odd + even + digits[9]) % 10 === digits[10];
}

export const validEmail = (value: string) => z.email().safeParse(value).success;
export const validPassword = (value: string) => value.length >= 8;

export function registrationIssue(name: string, email: string, password: string, accepted: boolean) {
  if (!name.trim()) return "name";
  if (!validEmail(email)) return "email";
  if (!validPassword(password)) return "shortPassword";
  if (!accepted) return "consent";
}

export function resetIssue(password: string, repeat: string) {
  if (!validPassword(password)) return "shortPassword";
  if (password !== repeat) return "mismatch";
}

export function companyIssue(body: OnboardingBody) {
  if (!body.companyName.trim()) return "company";
  if (!validTaxNumber(body.taxNumber)) return "tax";
  if (!provinces.includes(body.city)) return "city";
  if (!body.acceptTerms) return "consent";
}
