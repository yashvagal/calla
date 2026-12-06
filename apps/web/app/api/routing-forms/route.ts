import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { PermissionCheckService } from "@calcom/features/membership/services/PermissionCheckService";
import {
  getRoutingFormRepository,
  getRoutingFormService,
} from "@calcom/features/routing-forms/lib/getRoutingFormService";
import type { RoutingFormOwner } from "@calcom/features/routing-forms/repositories/RoutingFormRepository";
import { checkRateLimitAndThrowError } from "@calcom/lib/checkRateLimitAndThrowError";
import { MembershipRole } from "@calcom/prisma/enums";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const teamIdSchema = z.coerce.number().int().positive().optional();
const idSchema = z.coerce.number().int().positive();

// Anyone signed in manages their own forms; a team's forms belong to its owners and admins.
async function resolveOwner(
  teamId: number | undefined
): Promise<{ userId: number; username: string | null; owner: RoutingFormOwner } | NextResponse> {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ message: "Not signed in" }, { status: 401 });
  const username = session?.user?.username ?? null;
  if (teamId === undefined) return { userId, username, owner: { userId } };
  const allowed = await new PermissionCheckService().checkPermission({
    userId,
    teamId,
    permission: "team.update",
    fallbackRoles: [MembershipRole.ADMIN, MembershipRole.OWNER],
  });
  if (!allowed) {
    return NextResponse.json(
      { message: "Only team owners and admins can change the team's forms" },
      { status: 403 }
    );
  }
  return { userId, username, owner: { teamId } };
}

function teamIdFrom(request: NextRequest) {
  return teamIdSchema.safeParse(request.nextUrl.searchParams.get("teamId") ?? undefined);
}

async function getHandler(request: NextRequest) {
  const teamId = teamIdFrom(request);
  if (!teamId.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const caller = await resolveOwner(teamId.data);
  if (caller instanceof NextResponse) return caller;
  const [data, teams] = await Promise.all([
    getRoutingFormService().list(caller.owner),
    getRoutingFormRepository().findAdminTeams(caller.userId),
  ]);
  const team = teamId.data ? teams.find((t) => t.id === teamId.data) : null;
  // Where this owner's forms live publicly, so the editor can show and copy each form's link.
  const publicBase = team
    ? team.slug
      ? `/forms/team/${team.slug}`
      : null
    : caller.username
      ? `/forms/${caller.username}`
      : null;
  return NextResponse.json({ ...data, teams, publicBase });
}

async function postHandler(request: NextRequest) {
  const teamId = teamIdFrom(request);
  if (!teamId.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const caller = await resolveOwner(teamId.data);
  if (caller instanceof NextResponse) return caller;
  await checkRateLimitAndThrowError({
    rateLimitingType: "core",
    identifier: `routing-forms:write:${caller.userId}`,
  });
  const form = await getRoutingFormService().create(caller.owner, await request.json().catch(() => null));
  return NextResponse.json({ form });
}

async function putHandler(request: NextRequest) {
  const teamId = teamIdFrom(request);
  const id = idSchema.safeParse(request.nextUrl.searchParams.get("id"));
  if (!teamId.success || !id.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const caller = await resolveOwner(teamId.data);
  if (caller instanceof NextResponse) return caller;
  await checkRateLimitAndThrowError({
    rateLimitingType: "core",
    identifier: `routing-forms:write:${caller.userId}`,
  });
  const form = await getRoutingFormService().update(
    caller.owner,
    id.data,
    await request.json().catch(() => null)
  );
  return NextResponse.json({ form });
}

async function deleteHandler(request: NextRequest) {
  const teamId = teamIdFrom(request);
  const id = idSchema.safeParse(request.nextUrl.searchParams.get("id"));
  if (!teamId.success || !id.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const caller = await resolveOwner(teamId.data);
  if (caller instanceof NextResponse) return caller;
  await getRoutingFormService().delete(caller.owner, id.data);
  return NextResponse.json({ ok: true });
}

export const GET = defaultResponderForAppDir(getHandler);
export const POST = defaultResponderForAppDir(postHandler);
export const PUT = defaultResponderForAppDir(putHandler);
export const DELETE = defaultResponderForAppDir(deleteHandler);
