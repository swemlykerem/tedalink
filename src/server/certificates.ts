import { and, eq } from "drizzle-orm";
import { z } from "zod";
import {
  canVerify, certificateId, certificateKinds, numberPattern, platformVerifier, type FactoryLocation,
} from "@/domain/trust";
import type { SupplierCertificate } from "@/domain/types";
import { database } from "./db/client";
import { visibleSuppliers, type Scope } from "./db/dataset";
import { suppliers } from "./db/schema";
import { audit } from "./store";

const text = (length: number) => z.string().trim().min(1).max(length);
const supplierId = text(128);
const id = text(128);
const certificate = z.strictObject({
  kind: z.enum(certificateKinds),
  otherName: text(80).optional(),
  number: text(64).regex(numberPattern),
  issuer: text(120),
  validFrom: z.iso.date(),
  expiresOn: z.iso.date(),
  documentUrl: z.url({ protocol: /^https?$/ }).max(2048).optional(),
}).refine(value => value.kind === "other" ? !!value.otherName : !value.otherName);

export const changeSchema = z.discriminatedUnion("action", [
  z.strictObject({ supplierId, action: z.literal("add"), certificate }),
  z.strictObject({ supplierId, action: z.literal("renew"), id, certificate }),
  z.strictObject({ supplierId, action: z.literal("remove"), id }),
  z.strictObject({ supplierId, action: z.literal("verify"), id }),
  z.strictObject({
    supplierId, action: z.literal("profile"),
    foundedYear: z.number().int().min(1000).nullable(),
    employeeRange: z.string().trim().max(24).regex(/^(?:[1-9]\d*(?:-[1-9]\d*|\+)?)?$/),
    profile: z.strictObject({
      sectors: z.string().trim().max(200), contactName: z.string().trim().max(80),
      contactRole: z.string().trim().max(80), capacity: z.string().trim().max(240),
      openToVisits: z.boolean(), about: z.string().trim().max(400),
    }),
  }),
]);
type Change = z.infer<typeof changeSchema>;

// One scoped, minimal lookup for a grid of offers.
export async function offerCertificates(scope: Scope) {
  const db = await database();
  const rows = await db.select({ id: suppliers.id, certificates: suppliers.certificates })
    .from(suppliers).where(visibleSuppliers(db, scope));
  return rows.map(({ id, certificates }) => ({
    id, certificates: certificates.map(({ kind, expiresOn, source, validFrom }) => ({ kind, expiresOn, source, validFrom })),
  }));
}

function changeCertificates(current: SupplierCertificate[], change: Exclude<Change, { action: "profile" }>, today: string) {
  const certificates = [...current];
  const index = change.action === "add" ? -1 : current.findIndex(c => certificateId(c) === change.id);
  if (index < 0 && change.action !== "add") throw new Error("Sertifika bulunamadı.");
  const previous = current[index];

  if (change.action === "remove") {
    certificates.splice(index, 1);
  } else if (change.action === "verify") {
    // Simulated platform verification for the pilot. No issuer registry or external document fetch.
    if (previous.source !== "declared" || !canVerify(previous, today)) {
      throw new Error("Sertifika numarasını ve geçerlilik tarihlerini kontrol et.");
    }
    certificates[index] = { ...previous, source: "verified", verifiedBy: platformVerifier, verifiedOn: today };
  } else {
    const item = change.certificate;
    if (item.validFrom >= item.expiresOn || item.expiresOn < today) {
      throw new Error("Bitiş tarihi başlangıçtan sonra olmalı ve geçmişte olmamalı.");
    }
    if (previous && previous.kind !== item.kind) throw new Error("Sertifika türü değiştirilemez.");
    if (current.some((c, i) => i !== index && c.kind === item.kind && c.otherName === item.otherName)) {
      throw new Error("Bu sertifika zaten var. Yenile seçeneğini kullan.");
    }
    certificates[index < 0 ? current.length : index] = {
      ...item, id: previous?.id ?? crypto.randomUUID(), source: "declared",
    };
  }
  return certificates;
}

export async function changeTrust(scope: Scope, change: Change) {
  if (scope.supplierId !== change.supplierId) throw new Error("Tedarikçi bulunamadı.");
  const owned = and(eq(suppliers.id, scope.supplierId), eq(suppliers.organizationId, scope.organizationId));
  const db = await database();
  return db.transaction(async tx => {
    // Serialize read-modify-write operations on the JSON array, including parallel tabs.
    const [supplier] = await tx.select().from(suppliers).where(owned).for("update");
    if (!supplier) throw new Error("Tedarikçi bulunamadı.");
    if (change.action === "profile") {
      const { foundedYear, employeeRange, profile } = change;
      if (foundedYear && foundedYear > Number(scope.today.slice(0, 4))) throw new Error("Kuruluş yılını kontrol et.");
      const [min, max] = employeeRange.split("-").map(Number);
      if (min > max) throw new Error("Çalışan sayısı aralığını kontrol et.");
      const location: FactoryLocation = { ...supplier.location, trustProfile: profile };
      await tx.update(suppliers).set({ location, foundedYear, employeeRange: employeeRange || null }).where(owned);
      await audit(tx, scope, "update", "trust_profile", supplier.id);
    } else {
      const certificates = changeCertificates(supplier.certificates, change, scope.today);
      await tx.update(suppliers).set({ certificates }).where(owned);
      const id = change.action === "add" ? certificates.at(-1)!.id! : change.id;
      await audit(tx, scope, change.action, "certificate", id, { supplierId: supplier.id });
    }
    return { updatedOn: scope.today };
  });
}
