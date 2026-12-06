import { beforeEach, describe, expect, it, vi } from "vitest";

const retrieve = vi.fn();
const constructEvent = vi.fn();
const syncSubscription = vi.fn(async (sub: { id: string }) => ({ synced: sub.id }));

vi.mock("@lib/billing/stripePlans", () => ({
  getStripe: () => ({ webhooks: { constructEvent }, subscriptions: { retrieve } }),
  syncSubscription: (sub: { id: string }) => syncSubscription(sub),
}));

import { POST } from "../route";

function request(body = "{}", signature: string | null = "t=1,v1=sig") {
  return {
    headers: { get: (name: string) => (name === "stripe-signature" ? signature : null) },
    text: async () => body,
  } as unknown as Parameters<typeof POST>[0];
}

describe("billing webhook", () => {
  beforeEach(() => {
    vi.stubEnv("BILLING_STRIPE_WEBHOOK_SECRET", "whsec_test");
    retrieve.mockReset();
    constructEvent.mockReset();
    syncSubscription.mockClear();
  });

  it("re-reads subscription events through the API instead of trusting the payload shape", async () => {
    constructEvent.mockReturnValue({ type: "customer.subscription.updated", data: { object: { id: "sub_1" } } });
    retrieve.mockResolvedValue({ id: "sub_1", current_period_end: 1 });
    const res = await POST(request());
    expect(retrieve).toHaveBeenCalledWith("sub_1");
    expect(syncSubscription).toHaveBeenCalledWith({ id: "sub_1", current_period_end: 1 });
    expect(await res.json()).toEqual({ synced: "sub_1" });
  });

  it("rejects a bad signature without syncing", async () => {
    constructEvent.mockImplementation(() => {
      throw new Error("bad");
    });
    const res = await POST(request());
    expect(res.status).toBe(400);
    expect(syncSubscription).not.toHaveBeenCalled();
  });

  it("rejects a request with no signature header", async () => {
    const res = await POST(request("{}", null));
    expect(res.status).toBe(400);
  });

  it("ignores events Calla does not handle", async () => {
    constructEvent.mockReturnValue({ type: "invoice.paid", data: { object: {} } });
    const res = await POST(request());
    expect(await res.json()).toEqual({ ignored: "invoice.paid" });
  });
});
