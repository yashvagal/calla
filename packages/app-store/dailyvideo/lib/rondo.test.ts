import { describe, expect, it } from "vitest";
import {
  callaRoomCode,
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
    const adapter = RondoVideoApiAdapter("https://rondo.studiko.app");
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
});
