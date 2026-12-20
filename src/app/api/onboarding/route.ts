import { eq } from "drizzle-orm";
import { connection } from "next/server";
import { z } from "zod";
import { database } from "@/server/db/client";
import { companies, member, organization, session, suppliers, user } from "@/server/db/schema";
import { error, json, withBody } from "@/server/http";
import { forbidden, me, signedIn, unauthorized } from "@/server/session";
import { audit } from "@/server/store";

const schema = z.object({
  kind: z.enum(["buyer", "supplier"]),
  companyName: z.string().trim().min(1).max(200),
  taxNumber: z.string().trim(),
  city: z.string().trim().min(1).max(100),
  acceptTerms: z.boolean().optional(),
});

export async function POST(request: Request) {
  await connection();
  const identity = await signedIn(request);
  if (!identity) return unauthorized();
  if (!identity.user.emailVerified) return forbidden();
  return withBody(request, schema, async ({ kind, companyName: name, city, taxNumber, acceptTerms }) => {
    if (!/^\d{10,11}$/.test(taxNumber)) return error(400, "VKN 10, TCKN 11 rakam olmalı.");
    if (!acceptTerms) return error(400, "Kullanım koşullarını ve KVKK bildirimini onaylayın.");
    const userId = identity.user.id;
    const organizationId = crypto.randomUUID();
    const result = await (await database()).transaction(async tx => {
      await tx.select({ id: user.id }).from(user).where(eq(user.id, userId)).for("update");
      if (await tx.query.member.findFirst({ where: eq(member.userId, userId) })) {
        return error(400, "Zaten bir firmaya bağlısınız.");
      }
      const [created] = await tx.insert(organization).values({
        id: organizationId, slug: organizationId, name, kind, city, taxNumber, termsAcceptedAt: new Date(),
      }).onConflictDoNothing({ target: organization.taxNumber }).returning({ id: organization.id });
      if (!created) return error(400, "Bu numarayla firma oluşturulamadı.");
      const profile = {
        id: crypto.randomUUID(), organizationId, name,
        // Onboarding collects only a city. Coordinates come with the purchasing import.
        location: { city, lat: 0, lon: 0 },
      };
      if (kind === "buyer") {
        await tx.insert(companies).values({ ...profile, sector: "", downtimeCostPerDayTry: 0 });
      } else {
        await tx.insert(suppliers).values({ ...profile, categories: [], isSoleProprietorship: taxNumber.length === 11 });
      }
      await tx.insert(member).values({ id: crypto.randomUUID(), userId, organizationId, role: "owner" });
      await tx.update(session).set({ activeOrganizationId: organizationId }).where(eq(session.id, identity.session.id));
      await audit(tx, { organizationId, userId }, "create", "organization", organizationId, { kind });
    });
    if (result) return result;
    return json(await me({ ...identity, session: { ...identity.session, activeOrganizationId: organizationId } }));
  });
}
