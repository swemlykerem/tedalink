import { authClient } from "@/lib/auth-client";
import { check } from "./feedback";
import type { Assignable } from "./helpers";

// organizationClient() infers only Better Auth's built-in roles. The server
// also accepts manager and viewer per the shared membership contract.
type Invite = typeof authClient.organization.inviteMember;
export function inviteMember(organizationId: string, email: string, role: Assignable) {
  const invite = authClient.organization.inviteMember as (
    input: { organizationId: string; email: string; role: Assignable }
  ) => ReturnType<Invite>;
  return invite({ organizationId, email, role });
}

export type TeamMember = {
  id: string; userId: string; role: string; user: { name: string; email: string };
};

export type Invitation = {
  id: string; email: string; role: string | null; status: string; expiresAt: Date | string;
};

export function pendingInvitations(invitations: Invitation[], now: number) {
  return invitations.filter((item) => item.status === "pending" && new Date(item.expiresAt).getTime() > now);
}

export async function getMembers(organizationId: string) {
  const members: TeamMember[] = [];
  while (true) {
    const result = await authClient.organization.listMembers({
      query: { organizationId, limit: 100, offset: members.length, sortBy: "id", sortDirection: "asc" },
    });
    check(result);
    if (!result.data) throw new Error("Missing members");
    const { members: page, total } = result.data;
    members.push(...page);
    if (!page.length || members.length >= total) return members;
  }
}

export async function getInvitations(organizationId: string) {
  const result = await authClient.organization.listInvitations({ query: { organizationId } });
  check(result);
  return pendingInvitations(result.data ?? [], Date.now());
}
