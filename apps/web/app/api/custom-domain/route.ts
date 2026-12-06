import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import type { CustomDomainOwner } from "@calcom/features/custom-domains/repositories/CustomDomainRepository";
import { getCustomDomainService } from "@calcom/features/custom-domains/lib/getCustomDomainService";
import { PermissionCheckService } from "@calcom/features/membership/services/PermissionCheckService";
import { getPlanService } from "@calcom/features/plans/lib/getPlanService";
import { checkRateLimitAndThrowError } from "@calcom/lib/checkRateLimitAndThrowError";
import { MembershipRole } from "@calcom/prisma/enums";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const teamIdSchema = z.coerce.number().int().positive().optional();
const addSchema = z.object({ hostname: z.string().min(1).max(300), teamId: teamIdSchema });

// A team's domain is managed by its owners and admins; anyone signed in manages their own.
async function resolveOwner(teamId: number | undefined): Promise<{ userId: number; owner: CustomDomainOwner } | NextResponse> {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ message: "Not signed in" }, { status: 401 });
  if (teamId === undefined) return { userId, owner: { userId } };
  const allowed = await new PermissionCheckService().checkPermission({
    userId,
    teamId,
    permission: "team.update",
    fallbackRoles: [MembershipRole.ADMIN, MembershipRole.OWNER],
  });
  if (!allowed) return NextResponse.json({ message: "Only team owners and admins can change the team's domain" }, { status: 403 });
  return { userId, owner: { teamId } };
}

async function getHandler(request: NextRequest) {
  const teamId = teamIdSchema.safeParse(request.nextUrl.searchParams.get("teamId") ?? undefined);
  if (!teamId.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const caller = await resolveOwner(teamId.data);
  if (caller instanceof NextResponse) return caller;
  const service = getCustomDomainService();
  if (!service.isEnabled()) return NextResponse.json({ enabled: false, domain: null });
  const paid = await getPlanService().hasPaidPlan(caller.owner);
  const current = await service.get(caller.owner);
  // Only pending domains need a Cloudflare round trip; active ones are re-checked when the owner asks.
  const domain =
    current && (current.status === "PENDING" || request.nextUrl.searchParams.has("check"))
      ? await service.refresh(caller.owner)
      : current;
  return NextResponse.json({ enabled: true, paid, domain });
}

async function postHandler(request: NextRequest) {
  const parsed = addSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Enter a domain" }, { status: 400 });
  const caller = await resolveOwner(parsed.data.teamId);
  if (caller instanceof NextResponse) return caller;
  await checkRateLimitAndThrowError({ rateLimitingType: "core", identifier: `custom-domain:add:${caller.userId}` });
  // Custom domains are a paid feature (Yash, Dec 5). Only adding is gated: a domain that is already live
  // keeps working, and a lapsed plan already pauses bookings on its own.
  if (!(await getPlanService().hasPaidPlan(caller.owner))) {
    return NextResponse.json(
      { message: "Custom domains come with a paid plan. Choose a plan in Billing, then connect your domain." },
      { status: 403 }
    );
  }
  const domain = await getCustomDomainService().add(caller.owner, parsed.data.hostname);
  return NextResponse.json({ enabled: true, paid: true, domain });
}

async function deleteHandler(request: NextRequest) {
  const teamId = teamIdSchema.safeParse(request.nextUrl.searchParams.get("teamId") ?? undefined);
  if (!teamId.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const caller = await resolveOwner(teamId.data);
  if (caller instanceof NextResponse) return caller;
  await getCustomDomainService().remove(caller.owner);
  return NextResponse.json({ enabled: true, domain: null });
}

export const GET = defaultResponderForAppDir(getHandler);
export const POST = defaultResponderForAppDir(postHandler);
export const DELETE = defaultResponderForAppDir(deleteHandler);
