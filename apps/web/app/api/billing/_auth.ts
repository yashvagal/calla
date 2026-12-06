import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { PermissionCheckService } from "@calcom/features/membership/services/PermissionCheckService";
import type { PlanOwner } from "@calcom/features/plans/repositories/PlanRepository";
import { isBillingEnabled } from "@calcom/features/plans/services/PlanService";
import { MembershipRole } from "@calcom/prisma/enums";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { cookies, headers } from "next/headers";

export type BillingCaller = { userId: number; email: string; owner: PlanOwner };

// A team's plan is managed by its owners and admins; anyone signed in manages their own.
export async function resolveBillingCaller(
  teamId: number | undefined
): Promise<BillingCaller | { error: string; status: number }> {
  if (!isBillingEnabled()) return { error: "Billing is not used here", status: 404 };
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  const userId = session?.user?.id;
  const email = session?.user?.email;
  if (!userId || !email) return { error: "Not signed in", status: 401 };
  if (teamId === undefined) return { userId, email, owner: { userId } };
  const allowed = await new PermissionCheckService().checkPermission({
    userId,
    teamId,
    permission: "team.update",
    fallbackRoles: [MembershipRole.ADMIN, MembershipRole.OWNER],
  });
  if (!allowed) return { error: "Only team owners and admins can manage billing", status: 403 };
  return { userId, email, owner: { teamId } };
}
