import { describe, expect, it, vi } from "vitest";
import { attendanceToken } from "../lib/attendanceToken";
import { AttendanceGuestService } from "./AttendanceGuestService";

const SECRET = "test-secret";
const NOW = new Date("2026-12-03T12:00:00Z");
const token = attendanceToken("uid-1", SECRET);

function booking(overrides: Record<string, unknown> = {}) {
  return {
    uid: "uid-1",
    title: "Intro call",
    status: "ACCEPTED",
    startTime: new Date("2026-12-04T15:00:00Z"),
    endTime: new Date("2026-12-04T15:30:00Z"),
    metadata: { videoCallUrl: "https://meet.google.com/abc" },
    user: { name: "Host", timeZone: "America/New_York" },
    attendees: [{ timeZone: "Europe/Paris" }],
    ...overrides,
  };
}

function setup(row: ReturnType<typeof booking> | null) {
  const repo = {
    findByUidForGuest: vi.fn().mockResolvedValue(row),
    markConfirmed: vi.fn().mockResolvedValue(undefined),
  };
  return { repo, service: new AttendanceGuestService(repo as never, SECRET) };
}

describe("AttendanceGuestService", () => {
  it("rejects a bad token without reading the booking", async () => {
    const { repo, service } = setup(booking());
    await expect(service.view("uid-1", "nope", NOW)).resolves.toEqual({ state: "invalid" });
    expect(repo.findByUidForGuest).not.toHaveBeenCalled();
  });

  it("shows the ask in the guest's time zone, and viewing never confirms", async () => {
    const { repo, service } = setup(booking());
    await expect(service.view("uid-1", token, NOW)).resolves.toMatchObject({
      state: "ask",
      hostName: "Host",
      timeZone: "Europe/Paris",
    });
    expect(repo.markConfirmed).not.toHaveBeenCalled();
  });

  it("confirms an upcoming booking", async () => {
    const { repo, service } = setup(booking());
    await expect(service.confirm("uid-1", token, NOW)).resolves.toMatchObject({ state: "confirmed" });
    expect(repo.markConfirmed).toHaveBeenCalledWith({ uid: "uid-1", value: NOW.toISOString() });
  });

  it("says already confirmed and doesn't write again", async () => {
    const { repo, service } = setup(booking({ metadata: { attendanceConfirmedAt: "2026-12-03T10:00:00Z" } }));
    await expect(service.confirm("uid-1", token, NOW)).resolves.toMatchObject({ state: "confirmed" });
    expect(repo.markConfirmed).not.toHaveBeenCalled();
  });

  it("won't confirm a cancelled or finished meeting", async () => {
    const cancelled = setup(booking({ status: "CANCELLED" }));
    await expect(cancelled.service.confirm("uid-1", token, NOW)).resolves.toMatchObject({
      state: "cancelled",
    });
    const past = setup(booking({ endTime: new Date("2026-12-01T10:00:00Z") }));
    await expect(past.service.confirm("uid-1", token, NOW)).resolves.toMatchObject({ state: "past" });
    expect(cancelled.repo.markConfirmed).not.toHaveBeenCalled();
    expect(past.repo.markConfirmed).not.toHaveBeenCalled();
  });

  it("treats a missing booking as an invalid link", async () => {
    const { service } = setup(null);
    await expect(service.view("uid-1", token, NOW)).resolves.toEqual({ state: "invalid" });
  });
});
