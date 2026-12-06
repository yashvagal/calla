import { afterEach, describe, expect, it, vi } from "vitest";
import { mapStripeStatus, parseOwnerKey, planForPriceId, syncSubscription } from "../stripePlans";

describe("stripePlans", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("reads owners only from the exact user:/team: format", () => {
    expect(parseOwnerKey("user:12")).toEqual({ userId: 12 });
    expect(parseOwnerKey("team:3")).toEqual({ teamId: 3 });
    expect(parseOwnerKey("user:12; drop")).toBeNull();
    expect(parseOwnerKey(undefined)).toBeNull();
  });

  it("maps Stripe statuses onto plan statuses", () => {
    expect(mapStripeStatus("active")).toBe("ACTIVE");
    expect(mapStripeStatus("trialing")).toBe("TRIALING");
    expect(mapStripeStatus("unpaid")).toBe("PAST_DUE");
    expect(mapStripeStatus("incomplete_expired")).toBe("CANCELED");
  });

  it("knows a price only when it is one of Calla's four", () => {
    vi.stubEnv("BILLING_PRICE_TEAM_YEAR", "price_team_year");
    expect(planForPriceId("price_team_year")).toEqual({ tier: "TEAM", interval: "YEAR" });
    expect(planForPriceId("price_other")).toBeNull();
  });

  it("writes Stripe's state for the owner in the subscription metadata", async () => {
    vi.stubEnv("BILLING_PRICE_PERSONAL_MONTH", "price_personal_month");
    const upsertForOwner = vi.fn(async () => ({}));
    const result = await syncSubscription(
      {
        id: "sub_1",
        status: "active",
        customer: "cus_1",
        current_period_end: 1_800_000_000,
        metadata: { owner: "user:7" },
        items: { data: [{ quantity: 1, price: { id: "price_personal_month" } }] },
      } as never,
      { upsertForOwner } as never
    );
    expect(result).toEqual({ synced: "user:7" });
    expect(upsertForOwner).toHaveBeenCalledWith(
      { userId: 7 },
      expect.objectContaining({ tier: "PERSONAL", status: "ACTIVE", stripeSubscriptionId: "sub_1", seats: 1 })
    );
  });

  it("ignores subscriptions that aren't Calla's", async () => {
    const upsertForOwner = vi.fn();
    const result = await syncSubscription(
      {
        id: "sub_2",
        status: "active",
        customer: "cus_2",
        current_period_end: 0,
        metadata: {},
        items: { data: [] },
      } as never,
      { upsertForOwner } as never
    );
    expect(result).toHaveProperty("ignored");
    expect(upsertForOwner).not.toHaveBeenCalled();
  });
});
