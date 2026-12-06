import { prisma } from "@calcom/prisma";
import type { PrismaClient } from "@calcom/prisma/client";
import type { MembershipRole } from "@calcom/prisma/enums";

const teamSummarySelect = {
  id: true,
  name: true,
  slug: true,
  bio: true,
  logoUrl: true,
  hideBookATeamMember: true,
  isPrivate: true,
} as const;

const memberSelect = {
  role: true,
  accepted: true,
  user: { select: { id: true, name: true, email: true, username: true, avatarUrl: true } },
} as const;

export class TeamRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async findAcceptedByUserId({ userId }: { userId: number }) {
    return this.prismaClient.membership.findMany({
      where: { userId, accepted: true, team: { isOrganization: false } },
      select: {
        role: true,
        team: { select: { ...teamSummarySelect, _count: { select: { members: true } } } },
      },
      orderBy: { team: { name: "asc" } },
    });
  }

  async findById({ teamId }: { teamId: number }) {
    return this.prismaClient.team.findFirst({
      where: { id: teamId, isOrganization: false },
      select: teamSummarySelect,
    });
  }

  async findPublicBySlug({ slug }: { slug: string }) {
    return this.prismaClient.team.findFirst({
      where: { slug, parentId: null, isOrganization: false },
      select: {
        id: true,
        name: true,
        slug: true,
        bio: true,
        logoUrl: true,
        isPrivate: true,
        hideBookATeamMember: true,
        eventTypes: {
          where: { hidden: false },
          orderBy: [{ position: "desc" }, { id: "asc" }],
          select: {
            id: true,
            title: true,
            slug: true,
            description: true,
            length: true,
            schedulingType: true,
          },
        },
        members: {
          where: { accepted: true },
          orderBy: { createdAt: "asc" },
          select: { user: { select: { id: true, name: true, username: true, avatarUrl: true } } },
        },
      },
    });
  }

  async findMembers({ teamId }: { teamId: number }) {
    return this.prismaClient.membership.findMany({
      where: { teamId },
      select: memberSelect,
      orderBy: { createdAt: "asc" },
    });
  }

  async findMember({ teamId, userId }: { teamId: number; userId: number }) {
    return this.prismaClient.membership.findUnique({
      where: { userId_teamId: { userId, teamId } },
      select: { role: true, accepted: true },
    });
  }

  async countOwners({ teamId }: { teamId: number }) {
    return this.prismaClient.membership.count({ where: { teamId, role: "OWNER", accepted: true } });
  }

  async isSlugTaken({ slug, excludeTeamId }: { slug: string; excludeTeamId?: number }) {
    const team = await this.prismaClient.team.findFirst({
      where: { slug, parentId: null, ...(excludeTeamId ? { NOT: { id: excludeTeamId } } : {}) },
      select: { id: true },
    });
    return !!team;
  }

  async createWithOwner({ name, slug, ownerId }: { name: string; slug: string; ownerId: number }) {
    return this.prismaClient.team.create({
      data: {
        name,
        slug,
        members: { create: { userId: ownerId, role: "OWNER", accepted: true } },
      },
      select: teamSummarySelect,
    });
  }

  async update({
    teamId,
    data,
  }: {
    teamId: number;
    data: {
      name?: string;
      slug?: string;
      bio?: string | null;
      hideBookATeamMember?: boolean;
      isPrivate?: boolean;
    };
  }) {
    return this.prismaClient.team.update({ where: { id: teamId }, data, select: teamSummarySelect });
  }

  async delete({ teamId }: { teamId: number }) {
    await this.prismaClient.team.delete({ where: { id: teamId } });
  }

  async findUserIdByEmail({ email }: { email: string }) {
    const user = await this.prismaClient.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" }, locked: false },
      select: { id: true },
    });
    return user?.id ?? null;
  }

  async upsertMember({ teamId, userId, role }: { teamId: number; userId: number; role: MembershipRole }) {
    await this.prismaClient.membership.upsert({
      where: { userId_teamId: { userId, teamId } },
      create: { teamId, userId, role, accepted: true },
      update: { role, accepted: true },
    });
  }

  async updateMemberRole({ teamId, userId, role }: { teamId: number; userId: number; role: MembershipRole }) {
    await this.prismaClient.membership.update({
      where: { userId_teamId: { userId, teamId } },
      data: { role },
    });
  }

  // Hosts reference the membership, so they go with it; otherwise a removed person keeps
  // getting round-robin bookings for the team.
  async removeMember({ teamId, userId }: { teamId: number; userId: number }) {
    await this.prismaClient.$transaction([
      this.prismaClient.host.deleteMany({ where: { userId, eventType: { teamId } } }),
      this.prismaClient.membership.delete({ where: { userId_teamId: { userId, teamId } } }),
    ]);
  }
}
