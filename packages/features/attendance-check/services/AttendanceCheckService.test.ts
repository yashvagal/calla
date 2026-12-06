import { describe, expect, it, vi } from "vitest";
import { AttendanceCheckService } from "./AttendanceCheckService";

const HOUR = 60 * 60 * 1000;
const NOW = new Date("2026-12-03T12:00:00Z");

type Person = { name: string; email: string; timeZone: string; locale: string | null };
const host: Person = { name: "Host", email: "host@example.com", timeZone: "America/New_York", locale: "en" };
const guest: Person = { name: "Ana", email: "ana@example.com", timeZone: "Europe/Paris", locale: "fr" };

function booking(
  overrides: Partial<{ id: number; createdAt: Date; attendees: Person[]; user: Person | null }>
) {
  return {
    id: 1,
    uid: "uid-1",
    title: "Intro call",
    startTime: new Date(NOW.getTime() + 22 * HOUR),
    endTime: new Date(NOW.getTime() + 22.5 * HOUR),
    createdAt: new Date(NOW.getTime() - 5 * 24 * HOUR),
    location: "https://meet.google.com/abc",
    user: host,
    attendees: [guest],
    ...overrides,
  };
}

function setup({
  notAsked = [] as ReturnType<typeof booking>[],
  unconfirmed = [] as ReturnType<typeof booking>[],
  claim = true,
  enabled = true,
} = {}) {
  const repo = {
    findNotAsked: vi.fn().mockResolvedValue(notAsked),
    findUnconfirmed: vi.fn().mockResolvedValue(unconfirmed),
    markAsked: vi.fn().mockResolvedValue(claim),
    markHostNotified: vi.fn().mockResolvedValue(claim),
  };
  const send = { ask: vi.fn().mockResolvedValue(undefined), alert: vi.fn().mockResolvedValue(undefined) };
  const service = new AttendanceCheckService(repo as never, send, enabled);
  return { repo, send, service };
}

describe("AttendanceCheckService", () => {
  it("does nothing when the feature is off", async () => {
    const { repo, service } = setup({ enabled: false, notAsked: [booking({})] });
    await expect(service.runDue(NOW)).resolves.toMatchObject({ enabled: false, asked: 0 });
    expect(repo.findNotAsked).not.toHaveBeenCalled();
  });

  it("asks each guest about a day ahead and looks 20 to 26 hours out", async () => {
    const { repo, send, service } = setup({ notAsked: [booking({})] });
    await expect(service.runDue(NOW)).resolves.toMatchObject({ asked: 1, skipped: 0 });
    expect(repo.findNotAsked).toHaveBeenCalledWith({
      from: new Date(NOW.getTime() + 20 * HOUR),
      to: new Date(NOW.getTime() + 26 * HOUR),
      limit: 200,
    });
    expect(repo.markAsked).toHaveBeenCalledWith({ id: 1, value: NOW.toISOString() });
    expect(send.ask).toHaveBeenCalledWith(
      expect.objectContaining({ to: "ana@example.com", locale: "fr", hostName: "Host", bookingUid: "uid-1" })
    );
  });

  it("skips bookings made within the last day without emailing", async () => {
    const recent = booking({ createdAt: new Date(NOW.getTime() - 1 * HOUR) });
    const { repo, send, service } = setup({ notAsked: [recent] });
    await expect(service.runDue(NOW)).resolves.toMatchObject({ asked: 0, skipped: 1 });
    expect(repo.markAsked).toHaveBeenCalledWith({ id: 1, value: "skipped" });
    expect(send.ask).not.toHaveBeenCalled();
  });

  it("never asks the host, and asks a repeated guest once", async () => {
    const { send, service } = setup({ notAsked: [booking({ attendees: [host, guest, { ...guest }] })] });
    await service.runDue(NOW);
    expect(send.ask).toHaveBeenCalledTimes(1);
    expect(send.ask.mock.calls[0][0].to).toBe("ana@example.com");
  });

  it("marks a host-only booking skipped so the host is never alerted about it", async () => {
    const { repo, send, service } = setup({ notAsked: [booking({ attendees: [host] })] });
    await service.runDue(NOW);
    expect(repo.markAsked).toHaveBeenCalledWith({ id: 1, value: "skipped" });
    expect(send.ask).not.toHaveBeenCalled();
  });

  it("sends nothing when another run already claimed the booking", async () => {
    const { send, service } = setup({ notAsked: [booking({})], unconfirmed: [booking({})], claim: false });
    await expect(service.runDue(NOW)).resolves.toMatchObject({ asked: 0, alerted: 0 });
    expect(send.ask).not.toHaveBeenCalled();
    expect(send.alert).not.toHaveBeenCalled();
  });

  it("tells the host 3 hours ahead when a guest hasn't confirmed", async () => {
    const soon = booking({});
    const { repo, send, service } = setup({ unconfirmed: [soon] });
    await expect(service.runDue(NOW)).resolves.toMatchObject({ alerted: 1 });
    expect(repo.findUnconfirmed).toHaveBeenCalledWith({
      from: NOW,
      to: new Date(NOW.getTime() + 3 * HOUR),
      limit: 200,
    });
    expect(send.alert).toHaveBeenCalledWith(
      expect.objectContaining({ to: "host@example.com", guestNames: ["Ana"], bookingUid: "uid-1" })
    );
  });

  it("skips the alert when the booking has no host user", async () => {
    const { repo, send, service } = setup({ unconfirmed: [booking({ user: null })] });
    await service.runDue(NOW);
    expect(repo.markHostNotified).not.toHaveBeenCalled();
    expect(send.alert).not.toHaveBeenCalled();
  });
});
