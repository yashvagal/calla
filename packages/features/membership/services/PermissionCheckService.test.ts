import { MembershipRole } from "@calcom/prisma/enums";
import { describe, expect, it, vi } from "vitest";

import { PermissionCheckService } from "./PermissionCheckService";

type Row = { userId: number; teamId: number; role: MembershipRole };

function fakeRepo(rows: Row[], parents: Record<number, number | null> = {}) {
  return {
    findAcceptedRoleWithParent: vi.fn(async ({ userId, teamId }: { userId: number; teamId: number }) => ({
      role: rows.find((r) => r.userId === userId && r.teamId === teamId)?.role ?? null,
      parentId: parents[teamId] ?? null,
    })),
    findAcceptedTeamIdsByUserIdAndRoles: vi.fn(
      async ({ userId, roles }: { userId: number; roles: MembershipRole[] }) =>
        rows.filter((r) => r.userId === userId && roles.includes(r.role)).map((r) => r.teamId)
    ),
  };
}

describe("PermissionCheckService", () => {
  const rows: Row[] = [
    { userId: 1, teamId: 10, role: MembershipRole.OWNER },
    { userId: 2, teamId: 10, role: MembershipRole.MEMBER },
    { userId: 3, teamId: 99, role: MembershipRole.ADMIN },
  ];

  it("allows a role listed in fallbackRoles", async () => {
    const service = new PermissionCheckService(fakeRepo(rows));
    await expect(
      service.checkPermission({ userId: 1, teamId: 10, permission: "team.update" })
    ).resolves.toBe(true);
  });

  it("denies a member when only admins and owners are allowed", async () => {
    const service = new PermissionCheckService(fakeRepo(rows));
    await expect(
      service.checkPermission({ userId: 2, teamId: 10, permission: "team.update" })
    ).resolves.toBe(false);
  });

  it("allows a member when the call site lists MEMBER", async () => {
    const service = new PermissionCheckService(fakeRepo(rows));
    await expect(
      service.checkPermission({
        userId: 2,
        teamId: 10,
        permission: "eventType.read",
        fallbackRoles: [MembershipRole.MEMBER, MembershipRole.ADMIN, MembershipRole.OWNER],
      })
    ).resolves.toBe(true);
  });

  it("denies someone with no membership", async () => {
    const service = new PermissionCheckService(fakeRepo(rows));
    await expect(
      service.checkPermission({ userId: 4, teamId: 10, permission: "booking.readTeamBookings" })
    ).resolves.toBe(false);
  });

  it("lets an org admin act on a team inside the org", async () => {
    const service = new PermissionCheckService(fakeRepo(rows, { 10: 99 }));
    await expect(
      service.checkPermission({ userId: 3, teamId: 10, permission: "team.update" })
    ).resolves.toBe(true);
  });

  it("returns only the teams where the role qualifies", async () => {
    const service = new PermissionCheckService(fakeRepo(rows));
    await expect(
      service.getTeamIdsWithPermission({ userId: 2, permission: "eventType.update" })
    ).resolves.toEqual([]);
    await expect(
      service.getTeamIdsWithPermission({
        userId: 2,
        permission: "eventType.read",
        fallbackRoles: [MembershipRole.MEMBER],
      })
    ).resolves.toEqual([10]);
  });
});
