import { prisma } from "@calcom/prisma";
import type { PrismaClient } from "@calcom/prisma/client";
import type { PlanInterval, PlanStatus, PlanTier } from "@calcom/prisma/enums";

const planSelect = {
  id: true,
  userId: true,
  teamId: true,
  tier: true,
  status: true,
  interval: true,
  seats: true,
  trialEndsAt: true,
  currentPeriodEnd: true,
  stripeCustomerId: true,
  stripeSubscriptionId: true,
} as const;

export type PlanOwner = { userId: number } | { teamId: number };

export type PlanUpsert = {
  tier: PlanTier;
  status: PlanStatus;
  interval: PlanInterval | null;
  seats: number;
  currentPeriodEnd: Date | null;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
};

export class PlanRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async findByOwner(owner: PlanOwner) {
    return this.prismaClient.planSubscription.findUnique({ where: owner, select: planSelect });
  }

  async findByStripeSubscriptionId(stripeSubscriptionId: string) {
    return this.prismaClient.planSubscription.findUnique({
      where: { stripeSubscriptionId },
      select: planSelect,
    });
  }

  async upsertForOwner(owner: PlanOwner, data: PlanUpsert) {
    return this.prismaClient.planSubscription.upsert({
      where: owner,
      create: { ...owner, ...data },
      update: data,
      select: planSelect,
    });
  }

  async updateByStripeSubscriptionId(stripeSubscriptionId: string, data: Partial<PlanUpsert>) {
    return this.prismaClient.planSubscription.update({
      where: { stripeSubscriptionId },
      data,
      select: planSelect,
    });
  }

  async findLiveTeamPlansWithStripe() {
    return this.prismaClient.planSubscription.findMany({
      where: {
        teamId: { not: null },
        stripeSubscriptionId: { not: null },
        status: { in: ["ACTIVE", "TRIALING", "PAST_DUE"] },
      },
      select: { teamId: true, seats: true, stripeSubscriptionId: true },
    });
  }

  async findUserCreatedAt(userId: number) {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { createdDate: true },
    });
    return user?.createdDate ?? null;
  }

  async findTeamCreatedAt(teamId: number) {
    const team = await this.prismaClient.team.findUnique({
      where: { id: teamId },
      select: { createdAt: true },
    });
    return team?.createdAt ?? null;
  }

  async countAcceptedMembers(teamId: number) {
    return this.prismaClient.membership.count({ where: { teamId, accepted: true } });
  }

  async findUserEmail(userId: number) {
    const user = await this.prismaClient.user.findUnique({ where: { id: userId }, select: { email: true } });
    return user?.email ?? null;
  }

  async findUserVerifiedEmail(userId: number) {
    const user = await this.prismaClient.user.findFirst({
      where: { id: userId, emailVerified: { not: null } },
      select: { email: true },
    });
    return user?.email ?? null;
  }

  async findTeamOwnerVerifiedEmails(teamId: number) {
    const owners = await this.prismaClient.membership.findMany({
      where: { teamId, role: "OWNER", accepted: true, user: { emailVerified: { not: null } } },
      select: { user: { select: { email: true } } },
    });
    return owners.map((owner) => owner.user.email);
  }

  async findTeamOwnerEmails(teamId: number) {
    const owners = await this.prismaClient.membership.findMany({
      where: { teamId, role: "OWNER", accepted: true },
      select: { user: { select: { email: true } } },
    });
    return owners.map((owner) => owner.user.email);
  }
}
