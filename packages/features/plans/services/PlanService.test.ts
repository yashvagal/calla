import { describe, expect, it, vi } from "vitest";
import { PlanService } from "./PlanService";

const NOW = new Date("2026-12-01T12:00:00Z");
const DAY = 24 * 60 * 60 * 1000;

type Row = {
  tier: "PERSONAL" | "TEAM";
  status: "TRIALING" | "ACTIVE" | "PAST_DUE" | "CANCELED";
  trialEndsAt: Date | null;
  currentPeriodEnd: Date | null;
  seats: number;
  stripeSubscriptionId: string | null;
};

function repo(row: Partial<Row> | null, createdAt = new Date(NOW.getTime() - 3 * DAY)) {
  return {
    findByOwner: vi.fn(async () =>
      row
        ? {
            id: 1,
            userId: 1,
            teamId: null,
            interval: null,
            stripeCustomerId: null,
            tier: "PERSONAL",
            status: "ACTIVE",
            trialEndsAt: null,
            currentPeriodEnd: null,
            seats: 1,
            stripeSubscriptionId: null,
            ...row,
          }
        : null
    ),
    findUserCreatedAt: vi.fn(async () => createdAt),
    findTeamCreatedAt: vi.fn(async () => createdAt),
    countAcceptedMembers: vi.fn(async () => 4),
  };
}

describe("PlanService", () => {
  it("lets everything through when billing is off (the internal Scheduler)", async () => {
    const r = repo(null);
    const service = new PlanService(r as never, false);
    await expect(service.canEventAcceptBookings({ teamId: null, ownerId: 1 }, NOW)).resolves.toBe(true);
    expect(r.findByOwner).not.toHaveBeenCalled();
  });

  it("gives a new account a 7-day trial counted from sign-up", async () => {
    const state = await new PlanService(repo(null) as never, true).getState({ userId: 1 }, NOW);
    expect(state.status).toBe("TRIALING");
    expect(state.canAcceptBookings).toBe(true);
    expect(state.trialEndsAt?.getTime()).toBe(NOW.getTime() - 3 * DAY + 7 * DAY);
  });

  it("pauses bookings once the trial is over with no plan", async () => {
    const service = new PlanService(repo(null, new Date(NOW.getTime() - 20 * DAY)) as never, true);
    const state = await service.getState({ userId: 1 }, NOW);
    expect(state.status).toBe("EXPIRED");
    await expect(service.assertEventCanAcceptBookings({ teamId: null, ownerId: 1 }, NOW)).rejects.toThrow(
      "isn't taking bookings"
    );
  });

  it("keeps bookings open for a week after a failed renewal", async () => {
    const pastDue = (daysAgo: number) =>
      new PlanService(
        repo({ status: "PAST_DUE", currentPeriodEnd: new Date(NOW.getTime() - daysAgo * DAY) }) as never,
        true
      ).getState({ userId: 1 }, NOW);
    expect((await pastDue(3)).canAcceptBookings).toBe(true);
    expect((await pastDue(8)).canAcceptBookings).toBe(false);
  });

  it("bills team events to the team and counts its members as seats", async () => {
    const r = repo(null);
    const service = new PlanService(r as never, true);
    const state = await service.getState({ teamId: 9 }, NOW);
    expect(state.tier).toBe("TEAM");
    expect(state.seats).toBe(4);
    await service.canEventAcceptBookings({ teamId: 9, ownerId: 1 }, NOW);
    expect(r.findByOwner).toHaveBeenLastCalledWith({ teamId: 9 });
  });

  it("treats a canceled plan as paused", async () => {
    const state = await new PlanService(repo({ status: "CANCELED" }) as never, true).getState(
      { userId: 1 },
      NOW
    );
    expect(state.canAcceptBookings).toBe(false);
  });

  describe("comped accounts", () => {
    const comped = ["yash@nightingalesolution.com", "yashvagal@gmail.com"];
    function compRepo(userEmail: string | null, ownerEmails: string[]) {
      return {
        ...repo(null, new Date(NOW.getTime() - 90 * DAY)),
        findUserEmail: vi.fn(async () => userEmail),
        findTeamOwnerEmails: vi.fn(async () => ownerEmails),
        findUserVerifiedEmail: vi.fn(async () => null as string | null),
        findTeamOwnerVerifiedEmails: vi.fn(async () => [] as string[]),
      };
    }

    it("keeps a comped account active long after the trial, with no plan", async () => {
      const r = compRepo("Yash@NightingaleSolution.com", []);
      const state = await new PlanService(r as never, true, comped).getState({ userId: 1 }, NOW);
      expect(state).toMatchObject({
        status: "ACTIVE",
        canAcceptBookings: true,
        trialEndsAt: null,
        comped: true,
      });
      expect(r.findByOwner).not.toHaveBeenCalled();
    });

    it("keeps every team a comped account owns active, at any size", async () => {
      const r = compRepo(null, ["someone@else.com", "yashvagal@gmail.com"]);
      const service = new PlanService(r as never, true, comped);
      await expect(service.canEventAcceptBookings({ teamId: 5, ownerId: 2 }, NOW)).resolves.toBe(true);
      expect((await service.getState({ teamId: 5 }, NOW)).seats).toBe(4);
    });

    it("leaves everyone else on the normal trial", async () => {
      const r = compRepo("jocj.jim@gmail.com", ["mike.sangiac@gmail.com"]);
      const service = new PlanService(r as never, true, comped);
      expect((await service.getState({ userId: 2 }, NOW)).status).toBe("EXPIRED");
      expect((await service.getState({ teamId: 9 }, NOW)).status).toBe("EXPIRED");
    });

    it("skips the email lookups when nobody is comped", async () => {
      const r = compRepo("yashvagal@gmail.com", []);
      await new PlanService(r as never, true, [], []).getState({ userId: 1 }, NOW);
      expect(r.findUserEmail).not.toHaveBeenCalled();
      expect(r.findUserVerifiedEmail).not.toHaveBeenCalled();
    });

    it("keeps verified accounts at Yash's company domains free, and teams they own", async () => {
      const r = compRepo(null, []);
      r.findUserVerifiedEmail.mockResolvedValue("Gokul@NightingaleSolution.com");
      r.findTeamOwnerVerifiedEmails.mockResolvedValue(["jocelyn@studiko.app"]);
      const service = new PlanService(r as never, true, [], ["nightingalesolution.com", "@studiko.app"]);
      expect(await service.getState({ userId: 3 }, NOW)).toMatchObject({ status: "ACTIVE", comped: true });
      expect(await service.getState({ teamId: 4 }, NOW)).toMatchObject({ status: "ACTIVE", comped: true });
    });

    it("does not comp an unverified or look-alike company address", async () => {
      const r = compRepo("someone@studiko.app", []);
      r.findUserVerifiedEmail.mockResolvedValue(null);
      const service = new PlanService(r as never, true, [], ["studiko.app"]);
      expect((await service.getState({ userId: 5 }, NOW)).status).toBe("EXPIRED");
      r.findUserVerifiedEmail.mockResolvedValue("x@notstudiko.app");
      expect((await service.getState({ userId: 5 }, NOW)).status).toBe("EXPIRED");
    });
  });
  describe("hasPaidPlan", () => {
    const paid = (row: Partial<Row> | null, createdAt?: Date) =>
      new PlanService(repo(row, createdAt) as never, true).hasPaidPlan({ userId: 1 }, NOW);

    it("is true when billing is off (the internal Scheduler)", async () => {
      await expect(new PlanService(repo(null) as never, false).hasPaidPlan({ userId: 1 }, NOW)).resolves.toBe(
        true
      );
    });

    it("is true for an active plan", async () => {
      await expect(paid({ status: "ACTIVE" })).resolves.toBe(true);
    });

    it("is false during the free trial", async () => {
      await expect(paid(null)).resolves.toBe(false);
      await expect(paid({ status: "TRIALING", trialEndsAt: new Date(NOW.getTime() + DAY) })).resolves.toBe(
        false
      );
    });

    it("is false once the trial ended or the plan was canceled", async () => {
      await expect(paid(null, new Date(NOW.getTime() - 20 * DAY))).resolves.toBe(false);
      await expect(paid({ status: "CANCELED" })).resolves.toBe(false);
    });

    it("counts a failed renewal only during its grace week", async () => {
      await expect(
        paid({ status: "PAST_DUE", currentPeriodEnd: new Date(NOW.getTime() - 3 * DAY) })
      ).resolves.toBe(true);
      await expect(
        paid({ status: "PAST_DUE", currentPeriodEnd: new Date(NOW.getTime() - 8 * DAY) })
      ).resolves.toBe(false);
    });

    it("is true for a comped account with no plan", async () => {
      const r = { ...repo(null), findUserEmail: vi.fn(async () => "yash@example.com") };
      const service = new PlanService(r as never, true, ["yash@example.com"], []);
      await expect(service.hasPaidPlan({ userId: 1 }, NOW)).resolves.toBe(true);
    });
  });
});
