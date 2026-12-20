import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { copy, errors } from "@/features/auth/messages";
import { DEV_BASE_URL, getAuth } from "./auth";
import { database } from "./db/client";
import { invitation, mailOutbox, user, verification } from "./db/schema";
import { sendMail } from "./mail";
import { api, login, setupTestDatabase } from "./test-db";

vi.mock("next/server", () => ({ connection: async () => {} }));
setupTestDatabase();

const email = "visitor@example.invalid";

describe("live example accounts", () => {
  beforeEach(() => {
    // The in-memory database is already initialized in test mode.
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("SIGNUP_ENABLED", undefined);
    vi.stubEnv("DEMO_ENABLED", "true");
    vi.stubEnv("BETTER_AUTH_URL", DEV_BASE_URL);
    vi.stubEnv("BETTER_AUTH_SECRET", crypto.randomUUID());
  });
  afterEach(() => vi.unstubAllEnvs());

  it("keeps demo sign-in and rejects mail operations before writing any data", async () => {
    const auth = await getAuth();
    expect(auth.options.emailAndPassword?.disableSignUp).toBe(true);
    const cookie = await login("buyer");
    const calls = [
      api("/api/auth/sign-up/email", "", { name: "Visitor", email, password: crypto.randomUUID() }),
      api("/api/auth/request-password-reset", "", { email }),
      api("/api/auth/send-verification-email", "", { email }),
      api("/api/auth/organization/invite-member", cookie, { email, role: "member" }),
    ];
    for (const request of calls) {
      const response = await auth.handler(request);
      expect(response.status).toBe(403);
      expect(await response.json()).toMatchObject({ code: "MAIL_DISABLED", message: errors.mailDisabled });
    }
    const db = await database();
    expect(await db.select().from(user).where(eq(user.email, email))).toEqual([]);
    expect(await db.select().from(invitation)).toEqual([]);
    expect(await db.select().from(verification)).toEqual([]);
    expect(await db.select().from(mailOutbox)).toEqual([]);
  });

  it("also rejects a direct reset with an existing link", async () => {
    const request = api("/api/auth/reset-password", "", { token: "unused", newPassword: crypto.randomUUID() });
    const response = await (await getAuth()).handler(request);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ code: "RESET_DISABLED", message: copy.resetClosed });
  });

  it("uses a supplied mail provider and never falls back to the local outbox", async () => {
    const message = { to: email, subject: "Subject", text: "Body" };
    await expect(sendMail(message)).rejects.toMatchObject({ message: errors.mailDisabled });
    const send = vi.fn();
    await sendMail(message, { send });
    expect(send).toHaveBeenCalledWith(message);
  });
});
