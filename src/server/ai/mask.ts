// Masks personal data in the buyer's sentence before it leaves for the model (brief §7).
// Company names are not personal data; contact details and national ids are.

const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
// Turkish mobile and landline numbers with optional +90 / 0, spaces, dots or dashes.
const PHONE = /(?:\+90[\s.-]?|0)?\(?[2-5]\d{2}\)?[\s.-]?\d{3}[\s.-]?\d{2}[\s.-]?\d{2}\b/g;
// T.C. kimlik no: 11 digits, first not zero.
const NATIONAL_ID = /\b[1-9]\d{10}\b/g;
const IBAN = /\bTR\d{2}(?:\s?\d{4}){5}\s?\d{2}\b/gi;

export function maskPersonalData(text: string): string {
  return text
    .replace(EMAIL, "[e-posta]")
    .replace(IBAN, "[iban]")
    .replace(NATIONAL_ID, "[kimlik no]")
    .replace(PHONE, "[telefon]");
}
