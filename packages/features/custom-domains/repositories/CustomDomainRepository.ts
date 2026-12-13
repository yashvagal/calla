import { prisma } from "@calcom/prisma";
import type { PrismaClient } from "@calcom/prisma/client";

export type CustomDomainOwner = { userId: number } | { teamId: number };
export type CustomDomainStatusDto = "PENDING" | "ACTIVE" | "FAILED";

export interface CustomDomainDto {
  id: number;
  hostname: string;
  status: CustomDomainStatusDto;
  cloudflareId: string | null;
  verifiedAt: Date | null;
}

export interface CustomDomainTargetDto {
  hostname: string;
  username: string | null;
  teamSlug: string | null;
  // The owner's own image: the team logo for a team domain, the profile photo for a personal one.
  logoUrl: string | null;
}

// What a branded booking email needs from the domain's owner.
export interface CustomDomainBrandingDto {
  hostname: string;
  name: string | null;
  logoUrl: string | null;
  brandColor: string | null;
}

const domainSelect = { id: true, hostname: true, status: true, cloudflareId: true, verifiedAt: true } as const;

function ownerWhere(owner: CustomDomainOwner) {
  return "teamId" in owner ? { teamId: owner.teamId } : { userId: owner.userId };
}

export class CustomDomainRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async findByOwner(owner: CustomDomainOwner): Promise<CustomDomainDto | null> {
    return this.prismaClient.customDomain.findFirst({ where: ownerWhere(owner), select: domainSelect });
  }

  async findByHostname(hostname: string): Promise<CustomDomainDto | null> {
    return this.prismaClient.customDomain.findUnique({ where: { hostname }, select: domainSelect });
  }

  async findActiveTarget(hostname: string): Promise<CustomDomainTargetDto | null> {
    const row = await this.prismaClient.customDomain.findFirst({
      where: { hostname, status: "ACTIVE" },
      select: {
        hostname: true,
        user: { select: { username: true, avatarUrl: true } },
        team: { select: { slug: true, logoUrl: true } },
      },
    });
    if (!row) return null;
    return {
      hostname: row.hostname,
      username: row.user?.username ?? null,
      teamSlug: row.team?.slug ?? null,
      logoUrl: (row.team ? row.team.logoUrl : row.user?.avatarUrl) ?? null,
    };
  }

  async findActiveBranding(owner: CustomDomainOwner): Promise<CustomDomainBrandingDto | null> {
    const row = await this.prismaClient.customDomain.findFirst({
      where: { ...ownerWhere(owner), status: "ACTIVE" },
      select: {
        hostname: true,
        user: { select: { name: true, avatarUrl: true, brandColor: true } },
        team: { select: { name: true, logoUrl: true, brandColor: true } },
      },
    });
    if (!row) return null;
    const source = row.team ?? row.user;
    return {
      hostname: row.hostname,
      name: source?.name ?? null,
      logoUrl: (row.team ? row.team.logoUrl : row.user?.avatarUrl) ?? null,
      brandColor: source?.brandColor ?? null,
    };
  }

  // Cancellations and reminders build their event without the team, so team events are found from the event type.
  async findEventTypeTeamId(eventTypeId: number): Promise<number | null> {
    const row = await this.prismaClient.eventType.findUnique({ where: { id: eventTypeId }, select: { teamId: true } });
    return row?.teamId ?? null;
  }

  async findPendingOwners(limit: number): Promise<CustomDomainOwner[]> {
    const rows = await this.prismaClient.customDomain.findMany({
      where: { status: "PENDING" },
      select: { userId: true, teamId: true },
      orderBy: { updatedAt: "asc" },
      take: limit,
    });
    return rows.map((row) => (row.teamId ? { teamId: row.teamId } : { userId: row.userId as number }));
  }

  async findPendingOwnersCreatedBefore(before: Date, limit: number): Promise<CustomDomainOwner[]> {
    const rows = await this.prismaClient.customDomain.findMany({
      where: { status: { not: "ACTIVE" }, createdAt: { lt: before } },
      select: { userId: true, teamId: true },
      take: limit,
    });
    return rows.map((row) => (row.teamId ? { teamId: row.teamId } : { userId: row.userId as number }));
  }

  async countCloudflare(): Promise<number> {
    return this.prismaClient.customDomain.count({ where: { cloudflareId: { not: null } } });
  }

  async createOwnHost(owner: CustomDomainOwner, hostname: string): Promise<CustomDomainDto> {
    return this.prismaClient.customDomain.create({
      data: { ...ownerWhere(owner), hostname, status: "ACTIVE", verifiedAt: new Date() },
      select: domainSelect,
    });
  }

  async create(owner: CustomDomainOwner, data: { hostname: string; cloudflareId: string }): Promise<CustomDomainDto> {
    return this.prismaClient.customDomain.create({
      data: { ...ownerWhere(owner), hostname: data.hostname, cloudflareId: data.cloudflareId },
      select: domainSelect,
    });
  }

  async updateStatus(id: number, status: CustomDomainStatusDto, verifiedAt: Date | null): Promise<CustomDomainDto> {
    return this.prismaClient.customDomain.update({
      where: { id },
      data: { status, verifiedAt },
      select: domainSelect,
    });
  }

  async delete(id: number): Promise<void> {
    await this.prismaClient.customDomain.delete({ where: { id } });
  }
}
