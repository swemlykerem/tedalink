// The browser's Better Auth client: sign-in, sign-up, sessions, companies and members.
import { organizationClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authClient = createAuthClient({ plugins: [organizationClient()] });
