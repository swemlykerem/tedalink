import type { MemberRole } from "@/lib/session-types";

export const copy = {
  login: "Giriş yap",
  register: "Hesap oluştur",
  signupClosed: "Yeni hesap açma şu an kapalı. Tedalink'i örnek hesaplarla deneyebilirsin.",
  resetClosed: "Şifre sıfırlama şu an kapalı. Örnek hesapların şifresi değişmez.",
  newHere: "Hesabın yok mu?",
  hasAccount: "Zaten hesabın var mı?",
  forgot: "Şifremi unuttum",
  email: "E-posta",
  workEmail: "İş e-postası",
  name: "Ad soyad",
  password: "Şifre",
  show: "Şifreyi göster",
  hide: "Şifreyi gizle",
  hint: "En az 8 karakter kullan.",
  enough: "Şifren yeterli uzunlukta.",
  kind: "Hesap türü",
  buyer: "Üretici",
  buyerHint: "Malzeme alıyorum.",
  supplier: "Tedarikçi",
  supplierHint: "Teklif veriyorum.",
  terms: "Kullanım koşullarını kabul ediyorum.",
  notice: "KVKK aydınlatma metnini",
  read: "okudum.",
  retry: "Tekrar dene",
  continue: "Devam et",
  verify: "E-postanı kontrol et",
  check: "Hesabını doğrulamak için şu adrese gönderdiğimiz bağlantıyı aç.",
  missing: "Bağlantı almak için kayıt sırasında kullandığın e-posta adresini gir.",
  resend: "Tekrar gönder",
  sent: "Doğrulama bağlantısı gönderildi.",
  change: "E-posta adresini değiştir",
  verified: "E-postan doğrulandı",
  verifiedBody: "Hesabını kullanmaya başlayabilirsin.",
  invalidLink: "Bu bağlantı geçersiz veya süresi dolmuş.",
  getLink: "Yeni bağlantı al",
  recovery: "Şifreni mi unuttun?",
  recoveryBody: "Şifreni yenilemek için hesabına bağlı e-posta adresini gir.",
  request: "Bağlantı gönder",
  requested: "Bu adrese bağlı bir hesap varsa şifre yenileme bağlantısı gönderdik.",
  reset: "Şifreni yenile",
  newPassword: "Yeni şifre",
  repeat: "Yeni şifreyi tekrarla",
  save: "Şifreyi kaydet",
  saved: "Şifren yenilendi",
  savedBody: "Yeni şifrenle giriş yapabilirsin.",
  create: "Firma oluştur",
  company: "Firma adı",
  tax: "Vergi numarası",
  taxHint: "10 haneli vergi numaranı (VKN) veya şahıs işletmen için 11 haneli T.C. kimlik numaranı (TCKN) gir.",
  city: "İl",
  selectCity: "İl seç",
  examples: "Örnek hesapla dene",
  exampleBuyerSector: "Otomotiv yan sanayi · Bursa",
  tryBuyer: "Riskleri gör, B planı bul, talep gönder.",
  trySupplier: "Talebi yanıtla, puanını gör, itiraz et.",
  switching: "Örnek hesaba geçiliyor",
  noExamples: "Şu anda kullanılabilir örnek hesap yok.",
  pick: "Örnek hesapları gör",
  invitation: "Firma daveti",
  invitationBody: "Daveti görmek için davet aldığın e-posta adresiyle giriş yap veya hesap oluştur.",
  invitationLogin: "Daveti görmek için davet aldığın e-posta adresiyle giriş yap.",
  role: "Rolün",
  accept: "Daveti kabul et",
  decline: "Reddet",
  declined: "Daveti reddettin.",
  accepted: "Firmaya katıldın.",
  unavailable: "Bu davet artık geçerli değil. Firma yöneticisinden yeni bir davet iste.",
  wrongUser: "Bu davet başka bir e-posta adresine gönderildi. Davet aldığın hesapla giriş yap.",
  roles: {
    owner: "Firma sahibi", admin: "Yönetici", manager: "Onay yetkilisi", member: "Üye", viewer: "Görüntüleyici",
  } satisfies Record<MemberRole, string>,
};

export const errors = {
  mailDisabled: "E-posta gönderimi bu sürümde kapalı.",
  generic: "İşlem tamamlanamadı. Tekrar dene.",
  rate: "Çok fazla deneme yaptın. Biraz bekleyip tekrar dene.",
  credentials: "E-posta adresin veya şifren hatalı.",
  unverified: "E-posta adresin henüz doğrulanmadı.",
  duplicate: "Bu e-posta adresi kayıtlı. Giriş yapmayı dene.",
  name: "Adını ve soyadını gir.",
  email: "Geçerli bir e-posta adresi gir.",
  password: "Şifreni gir.",
  shortPassword: "Şifren en az 8 karakter olmalı.",
  longPassword: "Daha kısa bir şifre seç.",
  mismatch: "Şifreler eşleşmiyor. İki alana da aynı şifreyi gir.",
  consent: "Devam etmek için kullanım koşullarını kabul et ve KVKK metnini oku.",
  company: "Firma adını gir.",
  tax: "Numara geçersiz. VKN için 10, TCKN için 11 rakam gir ve rakamları kontrol et.",
  city: "Firmanın bulunduğu ili seç.",
  alreadyVerified: "E-postan zaten doğrulandı. Giriş yapabilirsin.",
};

export function authError(error: { status?: number; code?: string }) {
  if (error.status === 429) return errors.rate;
  switch (error.code) {
    case "MAIL_DISABLED": return errors.mailDisabled;
    case "RESET_DISABLED": return copy.resetClosed;
    case "INVALID_EMAIL_OR_PASSWORD":
    case "INVALID_PASSWORD":
    case "USER_NOT_FOUND": return errors.credentials;
    case "EMAIL_NOT_VERIFIED":
    case "EMAIL_VERIFICATION_REQUIRED_FOR_INVITATION": return errors.unverified;
    case "EMAIL_ALREADY_VERIFIED": return errors.alreadyVerified;
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL": return errors.duplicate;
    case "INVALID_EMAIL": return errors.email;
    case "PASSWORD_TOO_SHORT": return errors.shortPassword;
    case "PASSWORD_TOO_LONG": return errors.longPassword;
    case "INVITATION_NOT_FOUND":
    case "ORGANIZATION_NOT_FOUND": return copy.unavailable;
    case "YOU_ARE_NOT_THE_RECIPIENT_OF_THE_INVITATION": return copy.wrongUser;
    default: return errors.generic;
  }
}
