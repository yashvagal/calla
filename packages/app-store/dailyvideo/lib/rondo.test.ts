import { describe, expect, it, vi } from "vitest";

const findMany = vi.fn();
vi.mock("@calcom/prisma", () => ({
  prisma: { membership: { findMany: (...args: unknown[]) => findMany(...args) } },
}));
vi.mock("@calcom/prisma/enums", () => ({
  MembershipRole: { OWNER: "OWNER", ADMIN: "ADMIN", MEMBER: "MEMBER" },
}));

import {
  callaRoomCode,
  canHostRondoRoom,
  isRondoHostEmail,
  RONDO_VIDEO_TYPE,
  RondoVideoApiAdapter,
  rondoRoomFor,
} from "./rondo";

const hosts = "host@example.com,owner@example.org,@studio.example";

describe("Rondo rooms for Calla Video", () => {
  it("derives the same room code as Rondo", () => {
    expect(callaRoomCode("test-uid-123")).toBe("c-zqd3kibzzff3");
  });

  it("builds the room link from the booking uid", () => {
    expect(rondoRoomFor("test-uid-123", "https://rondo.studiko.app")).toEqual({
      type: RONDO_VIDEO_TYPE,
      id: "c-zqd3kibzzff3",
      password: "",
      url: "https://rondo.studiko.app/r/c-zqd3kibzzff3",
    });
  });

  it("refuses to make a room without a booking uid", () => {
    expect(() => rondoRoomFor(undefined, "https://rondo.studiko.app")).toThrow("booking uid");
  });

  it("keeps the same room when a booking is rescheduled", async () => {
    const adapter = RondoVideoApiAdapter("https://rondo.studiko.app", async () => true);
    const event = { uid: "test-uid-123" } as never;
    const created = await adapter?.createMeeting(event);
    const updated = await adapter?.updateMeeting({} as never, event);
    expect(updated?.url).toBe(created?.url);
  });

  it("lets only Rondo hosts pick it", () => {
    expect(isRondoHostEmail("Host@Example.com", hosts)).toBe(true);
    expect(isRondoHostEmail("teammate@studio.example", hosts)).toBe(true);
    expect(isRondoHostEmail("someone@notstudio.example.evil", hosts)).toBe(false);
    expect(isRondoHostEmail("guest@example.com", hosts)).toBe(false);
    expect(isRondoHostEmail("host@example.com", undefined)).toBe(false);
  });

  it("gives no room to an organizer who is not a Rondo host", async () => {
    const adapter = RondoVideoApiAdapter("https://rondo.studiko.app", async () => false);
    await expect(adapter?.createMeeting({ uid: "test-uid-123" } as never)).rejects.toThrow("Rondo hosts");
  });

  it("lets a host organize, or a team with a host as owner or admin", async () => {
    vi.stubEnv("RONDO_HOST_EMAILS", hosts);
    expect(await canHostRondoRoom({ organizer: { email: "host@example.com" } } as never)).toBe(true);
    expect(await canHostRondoRoom({ organizer: { email: "guest@example.com" } } as never)).toBe(false);
    findMany.mockResolvedValueOnce([{ user: { email: "teammate@studio.example" } }]);
    expect(
      await canHostRondoRoom({ organizer: { email: "member@example.net" }, team: { id: 7 } } as never)
    ).toBe(true);
    findMany.mockResolvedValueOnce([{ user: { email: "guest@example.com" } }]);
    expect(
      await canHostRondoRoom({ organizer: { email: "member@example.net" }, team: { id: 8 } } as never)
    ).toBe(false);
    vi.unstubAllEnvs();
  });
});
