import { beforeEach, describe, expect, it, vi } from "vitest";

const { create } = vi.hoisted(() => ({ create: vi.fn() }));
vi.mock("@calcom/prisma", () => ({
  prisma: { webhook: { create: (...args: unknown[]) => create(...args) }, eventType: { findFirst: vi.fn() } },
}));
vi.mock("@calcom/features/webhooks/lib/scheduleTrigger", () => ({
  updateTriggerForExistingBookings: vi.fn(),
}));
vi.mock("@calcom/lib/ssrfProtection", () => ({ validateUrlForSSRFSync: () => ({ isValid: true }) }));

import { createHandler } from "./create.handler";

const ctx = { user: { id: 7, role: "USER" } } as never;
const base = {
  subscriberUrl: "https://rondo.studiko.app/api/calla/hook",
  eventTriggers: ["BOOKING_CREATED" as const],
  active: true,
  payloadTemplate: null,
  secret: "s",
};

describe("webhook createHandler", () => {
  beforeEach(() => {
    create.mockReset();
    create.mockImplementation(async ({ data }: { data: Record<string, unknown> }) => data);
  });

  it("gives a team webhook to the team only, without the teamId column", async () => {
    await createHandler({ ctx, input: { ...base, teamId: 2 } });
    const { data } = create.mock.calls[0][0];
    expect(data.team).toEqual({ connect: { id: 2 } });
    expect(data.user).toBeUndefined();
    expect(data.teamId).toBeUndefined();
  });

  it("gives a personal webhook to the signed-in user", async () => {
    await createHandler({ ctx, input: base });
    const { data } = create.mock.calls[0][0];
    expect(data.user).toEqual({ connect: { id: 7 } });
    expect(data.team).toBeUndefined();
  });
});
