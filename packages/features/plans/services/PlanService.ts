import type { PlanOwner, PlanRepository } from "@calcom/features/plans/repositories/PlanRepository";
import { ErrorCode } from "@calcom/lib/errorCodes";
import { ErrorWithCode } from "@calcom/lib/errors";

export const TRIAL_DAYS = 7;
// After a failed renewal, bookings keep working while the card is retried.
export const PAST_DUE_GRACE_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export type PlanTierName = "PERSONAL" | "TEAM";
export type PlanStatusName = "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED";

export type PlanState = {
  billingEnabled: boolean;
  tier: PlanTierName;
  status: PlanStatusName | "EXPIRED";
  canAcceptBookings: boolean;
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  seats: number;
  hasStripeSubscription: boolean;
  // Free for good: the account is on BILLING_COMP_EMAILS or a verified address at a BILLING_COMP_DOMAINS
  // company, or the team is owned by one that is.
  comped?: boolean;
};

type Repo = Pick<
  PlanRepository,
  | "findByOwner"
  | "findUserCreatedAt"
  | "findTeamCreatedAt"
  | "countAcceptedMembers"
  | "findUserEmail"
  | "findTeamOwnerEmails"
  | "findUserVerifiedEmail"
  | "findTeamOwnerVerifiedEmails"
>;

// Billing is a Calla feature: the internal Scheduler runs the same code with BILLING_ENABLED off,
// so every check passes there.
export function isBillingEnabled() {
  return process.env.BILLING_ENABLED === "true";
}

// Accounts that never pay (Yash's own addresses). Teams they own are free too, at any size.
export function compedEmailsFromEnv() {
  return (process.env.BILLING_COMP_EMAILS ?? "")
    .split(",")
    .map((email) => email.trim().toLowerCase())
    .filter(Boolean);
}

// Yash's companies (Nov 25): every account at these domains is free unless he says otherwise. Only
// verified addresses count, so nobody gets a free plan by signing up with an address they don't own.
export function compedDomainsFromEnv() {
  return (process.env.BILLING_COMP_DOMAINS ?? "")
    .split(",")
    .map((domain) => domain.trim().toLowerCase().replace(/^@/, ""))
    .filter(Boolean);
}

function domainOf(email: string) {
  return email.slice(email.lastIndexOf("@") + 1).toLowerCase();
}

export class PlanService {
  constructor(
    private readonly repo: Repo,
    private readonly billingEnabled: boolean = isBillingEnabled(),
    private readonly compedEmails: string[] = compedEmailsFromEnv(),
    private readonly compedDomains: string[] = compedDomainsFromEnv()
  ) {
    this.compedDomains = compedDomains.map((domain) => domain.trim().toLowerCase().replace(/^@/, ""));
  }

  private async isComped(owner: PlanOwner) {
    if (this.compedEmails.length > 0) {
      const emails =
        "teamId" in owner
          ? await this.repo.findTeamOwnerEmails(owner.teamId)
          : [await this.repo.findUserEmail(owner.userId)];
      if (emails.some((email) => !!email && this.compedEmails.includes(email.toLowerCase()))) return true;
    }
    if (this.compedDomains.length === 0) return false;
    const verified =
      "teamId" in owner
        ? await this.repo.findTeamOwnerVerifiedEmails(owner.teamId)
        : [await this.repo.findUserVerifiedEmail(owner.userId)];
    return verified.some((email) => !!email && this.compedDomains.includes(domainOf(email)));
  }

  async getState(owner: PlanOwner, now: Date = new Date()): Promise<PlanState> {
    const isTeam = "teamId" in owner;
    if (!this.billingEnabled) {
      return {
        billingEnabled: false,
        tier: isTeam ? "TEAM" : "PERSONAL",
        status: "ACTIVE",
        canAcceptBookings: true,
        trialEndsAt: null,
        currentPeriodEnd: null,
        seats: 0,
        hasStripeSubscription: false,
      };
    }

    if (await this.isComped(owner)) {
      return {
        billingEnabled: true,
        tier: isTeam ? "TEAM" : "PERSONAL",
        status: "ACTIVE",
        canAcceptBookings: true,
        trialEndsAt: null,
        currentPeriodEnd: null,
        seats: isTeam ? await this.repo.countAcceptedMembers(owner.teamId) : 1,
        hasStripeSubscription: false,
        comped: true,
      };
    }

    const plan = await this.repo.findByOwner(owner);
    if (plan) {
      const periodEnd = plan.currentPeriodEnd?.getTime() ?? 0;
      let canAcceptBookings = false;
      let status: PlanState["status"] = plan.status;
      if (plan.status === "ACTIVE") canAcceptBookings = true;
      else if (plan.status === "TRIALING") {
        canAcceptBookings = (plan.trialEndsAt?.getTime() ?? 0) > now.getTime();
        if (!canAcceptBookings) status = "EXPIRED";
      } else if (plan.status === "PAST_DUE") {
        canAcceptBookings = periodEnd + PAST_DUE_GRACE_DAYS * DAY_MS > now.getTime();
      }
      return {
        billingEnabled: true,
        tier: plan.tier,
        status,
        canAcceptBookings,
        trialEndsAt: plan.trialEndsAt,
        currentPeriodEnd: plan.currentPeriodEnd,
        seats: plan.seats,
        hasStripeSubscription: !!plan.stripeSubscriptionId,
      };
    }

    // No plan yet: everyone starts with a free trial counted from when the account or team was made.
    const createdAt = isTeam
      ? await this.repo.findTeamCreatedAt(owner.teamId)
      : await this.repo.findUserCreatedAt(owner.userId);
    const trialEndsAt = new Date((createdAt ?? now).getTime() + TRIAL_DAYS * DAY_MS);
    const inTrial = trialEndsAt.getTime() > now.getTime();
    return {
      billingEnabled: true,
      tier: isTeam ? "TEAM" : "PERSONAL",
      status: inTrial ? "TRIALING" : "EXPIRED",
      canAcceptBookings: inTrial,
      trialEndsAt,
      currentPeriodEnd: null,
      seats: isTeam ? await this.repo.countAcceptedMembers(owner.teamId) : 1,
      hasStripeSubscription: false,
    };
  }

  // Paid-only features (custom domains, Yash Dec 5) need a plan someone pays for, or a comped account.
  // A free trial does not count; a failed renewal still counts during its grace week.
  async hasPaidPlan(owner: PlanOwner, now: Date = new Date()): Promise<boolean> {
    const state = await this.getState(owner, now);
    if (!state.billingEnabled || state.comped) return true;
    if (state.status === "ACTIVE") return true;
    return state.status === "PAST_DUE" && state.canAcceptBookings;
  }

  // Team events bill the team; personal events bill the owner.
  async canEventAcceptBookings(event: { teamId: number | null; ownerId: number | null }, now?: Date) {
    if (!this.billingEnabled) return true;
    if (event.teamId) return (await this.getState({ teamId: event.teamId }, now)).canAcceptBookings;
    if (event.ownerId) return (await this.getState({ userId: event.ownerId }, now)).canAcceptBookings;
    return true;
  }

  async assertEventCanAcceptBookings(event: { teamId: number | null; ownerId: number | null }, now?: Date) {
    if (!(await this.canEventAcceptBookings(event, now))) {
      throw new ErrorWithCode(
        ErrorCode.Forbidden,
        "This booking page isn't taking bookings right now. Please contact the organizer."
      );
    }
  }
}
