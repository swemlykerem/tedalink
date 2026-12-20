import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { organization } from "better-auth/plugins";
import { adminAc, defaultAc, ownerAc } from "better-auth/plugins/organization/access";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { signupEnabled } from "@/features/auth/availability";
import { copy } from "@/features/auth/messages";
import { database, type Database } from "./db/client";
import { demos, examplesEnabled } from "./db/seed";
import * as schema from "./db/schema";
import { mailSenderName, requireMail, sendMail } from "./mail";
import { audit } from "./store";

export const DEV_BASE_URL = "http://localhost:3300";

export function authOrigins() {
  const baseURL = process.env.BETTER_AUTH_URL;
  if (process.env.NODE_ENV !== "production") {
    return { baseURL: baseURL || DEV_BASE_URL, trustedOrigins: [DEV_BASE_URL, "http://localhost:3000"] };
  }
  if (!baseURL) throw new Error("BETTER_AUTH_URL is required in production.");
  // Better Auth appends this environment variable even with explicit trustedOrigins.
  const origin = new URL(baseURL).origin;
  if (process.env.BETTER_AUTH_TRUSTED_ORIGINS?.split(",").some(value => value && value !== origin)) {
    throw new Error("Only the BETTER_AUTH_URL origin is allowed in production.");
  }
  // Better Auth automatically trusts the base URL.
  return { baseURL, trustedOrigins: [] };
}

function authSecret() {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (secret) return secret;
  if (process.env.NODE_ENV === "production") {
    throw new Error("BETTER_AUTH_SECRET is required in production.");
  }
  return "supplier-portal-local-development-only";
}

// Fail on production server initialization, before opening the database.
// Next also imports route modules while collecting build metadata.
if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
  authSecret();
  authOrigins();
}

const roles = {
  owner: ownerAc, admin: adminAc,
  manager: defaultAc.newRole({}), member: defaultAc.newRole({}), viewer: defaultAc.newRole({}),
};

const profile = z.strictObject({
  name: z.string().trim().min(1).max(200).optional(),
  city: z.string().trim().min(1).max(100).optional(),
  logo: z.string().regex(/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/]+={0,2}$/)
    .refine(value => Buffer.byteLength(value.split(",")[1] ?? "", "base64") <= 200 * 1024)
    .nullish(),
});

function denied(): never {
  throw new APIError("FORBIDDEN", { message: "Bu işlem için yetkiniz yok." });
}

function isDemoUser(id: string) {
  return demos.some(d => d.userId === id);
}

function createAuth(db: Database, secret: string) {
  const { baseURL, trustedOrigins } = authOrigins();
  const allowSignup = signupEnabled();
  return betterAuth({
    baseURL, trustedOrigins, secret,
    // Better Auth skips origin checks by default in tests.
    advanced: { disableOriginCheck: false },
    database: drizzleAdapter(db, { provider: "pg", schema }),
    rateLimit: { enabled: true },
    emailAndPassword: {
      enabled: true, disableSignUp: !allowSignup, minPasswordLength: 8, requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      async sendResetPassword({ user, token }) {
        if (isDemoUser(user.id)) return;
        const link = new URL("/sifre-yenile", baseURL);
        link.searchParams.set("token", token);
        await sendMail({
          to: user.email, subject: `${mailSenderName} — Şifrenizi yenileyin`,
          text: `${mailSenderName} hesabınıza yeni şifre belirlemek için bağlantıyı açın.`,
          link: link.href,
        });
      },
    },
    emailVerification: {
      sendOnSignUp: true, autoSignInAfterVerification: true,
      async sendVerificationEmail({ user, url }) {
        const link = new URL(url);
        link.searchParams.set("callbackURL", "/eposta-dogrulandi");
        await sendMail({
          to: user.email, subject: `${mailSenderName} — E-postanızı doğrulayın`,
          text: `${mailSenderName} hesabınızı doğrulamak için bağlantıyı açın.`,
          link: link.href,
        });
      },
    },
    databaseHooks: {
      session: { create: { async before(session) {
        if (isDemoUser(session.userId) && !examplesEnabled()) denied();
        const membership = await db.query.member.findFirst({
          where: eq(schema.member.userId, session.userId), orderBy: schema.member.createdAt,
        });
        return { data: { ...session, activeOrganizationId: membership?.organizationId ?? null } };
      } } },
    },
    hooks: {
      before: createAuthMiddleware(async ctx => {
        // Reject before Better Auth creates a user, reset token or pending invitation.
        if (["/sign-up/email", "/request-password-reset", "/send-verification-email", "/organization/invite-member"]
          .includes(ctx.path)) requireMail();
        if (!allowSignup && (ctx.path === "/request-password-reset" || ctx.path === "/reset-password" ||
          ctx.path.startsWith("/reset-password/"))) {
          throw new APIError("FORBIDDEN", { code: "RESET_DISABLED", message: copy.resetClosed });
        }
        if (ctx.path === "/organization/create") denied();
        if (ctx.path === "/organization/update" && !profile.safeParse(ctx.body?.data).success) denied();
        if (ctx.path.startsWith("/organization/") || ctx.path === "/change-password" || ctx.path === "/update-user") {
          const current = await getSessionFromCtx(ctx);
          if (current && isDemoUser(current.user.id) && (!examplesEnabled() ||
            ["/change-password", "/update-user", "/organization/leave", "/organization/accept-invitation"].includes(ctx.path))) {
            denied();
          }
        }
      }),
      after: createAuthMiddleware(async ctx => {
        if (!["/organization/remove-member", "/organization/update-member-role", "/organization/leave"].includes(ctx.path)) return;
        const actor = ctx.context.session?.user.id;
        const result = ctx.context.returned;
        if (!actor || !result || typeof result !== "object") return;
        const target = "member" in result ? result.member : result;
        if (target && typeof target === "object" && "organizationId" in target && "id" in target) {
          await audit(db, { organizationId: String(target.organizationId), userId: actor },
            ctx.path.split("/").at(-1)!, "member", String(target.id));
        }
      }),
    },
    plugins: [organization({
      roles, allowUserToCreateOrganization: false, disableOrganizationDeletion: true,
      requireEmailVerificationOnInvitation: true,
      schema: { organization: { additionalFields: {
        kind: { type: ["buyer", "supplier"], input: false },
        isDemo: { type: "boolean", input: false },
        demoToday: { type: "string", required: false, input: false },
        taxNumber: { type: "string", required: false, input: false },
        city: { type: "string", required: false },
        termsAcceptedAt: { type: "date", required: false, input: false },
      } } },
      async sendInvitationEmail({ id, email }) {
        await sendMail({
          to: email, subject: `${mailSenderName} — Firma davetiniz var`,
          text: `${mailSenderName} üzerindeki firma davetini incelemek için bağlantıyı açın.`,
          link: new URL("/davet/" + encodeURIComponent(id), baseURL).href,
        });
      },
      organizationHooks: {
        async beforeUpdateOrganization({ organization, member }) {
          if (member.role !== "owner" && member.role !== "admin") denied();
          const parsed = profile.safeParse(organization);
          if (!parsed.success || !Object.keys(parsed.data).length) denied();
          return { data: parsed.data };
        },
        async afterUpdateOrganization({ organization, user }) {
          if (!organization) return;
          const { id, name, city } = organization;
          await db.transaction(async tx => {
            for (const table of [schema.companies, schema.suppliers]) {
              await tx.update(table).set({
                name, location: sql`jsonb_set(${table.location}, '{city}', to_jsonb(${city}::text))`,
              }).where(eq(table.organizationId, id));
            }
            await audit(tx, { userId: user.id, organizationId: id }, "update", "organization", id);
          });
        },
        async beforeCreateInvitation({ invitation, organization }) {
          if (organization.isDemo || demos.some(d => d.email === invitation.email.toLowerCase()) ||
            !Object.hasOwn(roles, invitation.role)) denied();
        },
        async beforeUpdateMemberRole({ newRole }) {
          if (!Object.hasOwn(roles, newRole)) denied();
        },
        async beforeAcceptInvitation({ user, organization }) {
          if (organization.isDemo || isDemoUser(user.id) || !user.emailVerified) denied();
        },
        async afterCreateInvitation({ invitation, inviter }) {
          await audit(db, { userId: inviter.id, organizationId: invitation.organizationId }, "invite", "invitation", invitation.id);
        },
        async afterAcceptInvitation({ invitation, user }) {
          await audit(db, { userId: user.id, organizationId: invitation.organizationId }, "accept", "invitation", invitation.id);
        },
        async afterRejectInvitation({ invitation, user }) {
          await audit(db, { userId: user.id, organizationId: invitation.organizationId }, "reject", "invitation", invitation.id);
        },
        async afterCancelInvitation({ invitation, cancelledBy }) {
          await audit(db, { userId: cancelledBy.id, organizationId: invitation.organizationId }, "cancel", "invitation", invitation.id);
        },
      },
    })],
  });
}

let instance: ReturnType<typeof createAuth> | undefined;
export async function getAuth() {
  const secret = authSecret();
  const db = await database();
  return instance ??= createAuth(db, secret);
}
