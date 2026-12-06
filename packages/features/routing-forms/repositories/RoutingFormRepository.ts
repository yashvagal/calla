import { prisma } from "@calcom/prisma";
import type { Prisma, PrismaClient } from "@calcom/prisma/client";

export type RoutingFormOwner = { userId: number } | { teamId: number };
export type RoutingFormPublicTarget = { username: string } | { teamSlug: string };

export interface RoutingFormDto {
  id: number;
  userId: number | null;
  teamId: number | null;
  slug: string;
  title: string;
  description: string | null;
  questions: unknown;
  rules: unknown;
  fallbackEventTypeId: number | null;
  active: boolean;
  updatedAt: Date;
}

export interface RoutingFormWriteDto {
  slug: string;
  title: string;
  description: string | null;
  questions: unknown[];
  rules: unknown[];
  fallbackEventTypeId: number | null;
  active: boolean;
}

export interface OwnerEventTypeDto {
  id: number;
  slug: string;
  title: string;
  length: number;
  hidden: boolean;
}

export interface PublicRoutingFormDto extends RoutingFormDto {
  ownerName: string;
  ownerUsername: string | null;
  ownerTeamSlug: string | null;
}

const formSelect = {
  id: true,
  userId: true,
  teamId: true,
  slug: true,
  title: true,
  description: true,
  questions: true,
  rules: true,
  fallbackEventTypeId: true,
  active: true,
  updatedAt: true,
} as const;

function ownerWhere(owner: RoutingFormOwner) {
  return "teamId" in owner ? { teamId: owner.teamId } : { userId: owner.userId };
}

function toJson(data: RoutingFormWriteDto) {
  return {
    ...data,
    questions: data.questions as Prisma.InputJsonValue,
    rules: data.rules as Prisma.InputJsonValue,
  };
}

export class RoutingFormRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async findByOwner(owner: RoutingFormOwner): Promise<RoutingFormDto[]> {
    return this.prismaClient.routingForm.findMany({
      where: ownerWhere(owner),
      select: formSelect,
      orderBy: { updatedAt: "desc" },
    });
  }

  async findById(id: number): Promise<RoutingFormDto | null> {
    return this.prismaClient.routingForm.findUnique({ where: { id }, select: formSelect });
  }

  async findPublic(target: RoutingFormPublicTarget, slug: string): Promise<PublicRoutingFormDto | null> {
    const row = await this.prismaClient.routingForm.findFirst({
      where:
        "teamSlug" in target
          ? { slug, team: { slug: target.teamSlug, parentId: null } }
          : { slug, user: { username: target.username, organizationId: null } },
      select: {
        ...formSelect,
        user: { select: { name: true, username: true } },
        team: { select: { name: true, slug: true } },
      },
    });
    if (!row) return null;
    const { user, team, ...form } = row;
    return {
      ...form,
      ownerName: team?.name ?? user?.name ?? user?.username ?? "",
      ownerUsername: user?.username ?? null,
      ownerTeamSlug: team?.slug ?? null,
    };
  }

  async create(owner: RoutingFormOwner, data: RoutingFormWriteDto): Promise<RoutingFormDto> {
    return this.prismaClient.routingForm.create({
      data: { ...ownerWhere(owner), ...toJson(data) },
      select: formSelect,
    });
  }

  async update(id: number, data: RoutingFormWriteDto): Promise<RoutingFormDto> {
    return this.prismaClient.routingForm.update({ where: { id }, data: toJson(data), select: formSelect });
  }

  async delete(id: number): Promise<void> {
    await this.prismaClient.routingForm.delete({ where: { id } });
  }

  async findEventTypes(owner: RoutingFormOwner): Promise<OwnerEventTypeDto[]> {
    return this.prismaClient.eventType.findMany({
      where: "teamId" in owner ? { teamId: owner.teamId } : { userId: owner.userId, teamId: null },
      select: { id: true, slug: true, title: true, length: true, hidden: true },
      orderBy: [{ position: "desc" }, { id: "asc" }],
    });
  }

  async findAdminTeams(userId: number): Promise<{ id: number; name: string; slug: string | null }[]> {
    const memberships = await this.prismaClient.membership.findMany({
      where: { userId, accepted: true, role: { in: ["OWNER", "ADMIN"] }, team: { isOrganization: false } },
      select: { team: { select: { id: true, name: true, slug: true } } },
      orderBy: { teamId: "asc" },
    });
    return memberships.map((membership) => membership.team);
  }
}
