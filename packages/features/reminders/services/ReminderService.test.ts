import { describe, expect, it, vi } from "vitest";
import { ReminderService } from "./ReminderService";

const NOW = new Date("2026-11-23T12:00:00Z");
const minutes = (n: number) => n * 60_000;

function booking(overrides: Partial<{ id: number; start: Date; end: Date; created: Date }> = {}) {
  const start = overrides.start ?? new Date(NOW.getTime() + minutes(30));
  return {
    id: overrides.id ?? 1,
    uid: `uid-${overrides.id ?? 1}`,
    title: "Intro call",
    startTime: start,
    endTime: overrides.end ?? new Date(start.getTime() + minutes(30)),
    createdAt: overrides.created ?? new Date(NOW.getTime() - minutes(60 * 48)),
    location: "https://meet.example.com/x",
    user: { name: "Yash", email: "host@example.com", timeZone: "America/New_York", locale: "en" },
    attendees: [
      { name: "Guest", email: "guest@example.com", timeZone: "Europe/London", locale: "en" },
      { name: "Guest again", email: "GUEST@example.com", timeZone: "Europe/London", locale: "en" },
    ],
  };
}

function reminder(overrides: Record<string, unknown> = {}) {
  return {
    id: 10,
    eventTypeId: 5,
    timing: "BEFORE_START" as const,
    offsetMinutes: 60,
    recipient: "ATTENDEES" as const,
    subject: null,
    message: null,
    enabled: true,
    eventType: { title: "Intro", slug: "intro", team: null },
    ...overrides,
  };
}

function makeRepo(reminders: ReturnType<typeof reminder>[], bookings: ReturnType<typeof booking>[]) {
  const claimed = new Set<string>();
  return {
    findByEventTypeId: vi.fn(),
    findById: vi.fn(async ({ id }: { id: number }) => reminders.find((r) => r.id === id) ?? null),
    findAllEnabled: vi.fn(async () => reminders),
    create: vi.fn(async (input: unknown) => input),
    update: vi.fn(async (input: unknown) => input),
    delete: vi.fn(async () => undefined),
    findDueBookings: vi.fn(async () => bookings),
    claimSend: vi.fn(async ({ reminderId, bookingId }: { reminderId: number; bookingId: number }) => {
      const key = `${reminderId}:${bookingId}`;
      if (claimed.has(key)) return false;
      claimed.add(key);
      return true;
    }),
  };
}

describe("ReminderService.runDue", () => {
  it("emails each attendee once, using a window anchored on the start time", async () => {
    const repo = makeRepo([reminder()], [booking()]);
    const send = vi.fn(async () => undefined);
    const result = await new ReminderService(repo as never, send).runDue(NOW);

    expect(repo.findDueBookings).toHaveBeenCalledWith(
      expect.objectContaining({
        anchor: "startTime",
        windowStart: NOW,
        windowEnd: new Date(NOW.getTime() + minutes(60)),
      })
    );
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ to: "guest@example.com", eventTitle: "Intro call" })
    );
    expect(result.sent).toBe(1);
  });

  it("never sends the same reminder twice across runs", async () => {
    const repo = makeRepo([reminder()], [booking()]);
    const send = vi.fn(async () => undefined);
    const service = new ReminderService(repo as never, send);
    await service.runDue(NOW);
    await service.runDue(NOW);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it("skips a booking made inside the reminder window", async () => {
    const repo = makeRepo([reminder()], [booking({ created: new Date(NOW.getTime() - minutes(5)) })]);
    const send = vi.fn(async () => undefined);
    const result = await new ReminderService(repo as never, send).runDue(NOW);
    expect(send).not.toHaveBeenCalled();
    expect(result.skipped).toBe(1);
  });

  it("sends follow-ups to the host and attendees after the end", async () => {
    const ended = booking({
      start: new Date(NOW.getTime() - minutes(120)),
      end: new Date(NOW.getTime() - minutes(90)),
    });
    const repo = makeRepo(
      [reminder({ timing: "AFTER_END", recipient: "EVERYONE", offsetMinutes: 60 })],
      [ended]
    );
    const send = vi.fn(async () => undefined);
    await new ReminderService(repo as never, send).runDue(NOW);

    expect(repo.findDueBookings).toHaveBeenCalledWith(
      expect.objectContaining({ anchor: "endTime", windowEnd: new Date(NOW.getTime() - minutes(60)) })
    );
    expect(send.mock.calls.map((call) => (call as unknown as [{ to: string }])[0].to).sort()).toEqual([
      "guest@example.com",
      "host@example.com",
    ]);
  });
});

describe("ReminderService management", () => {
  it("rejects offsets outside 5 minutes to 30 days", async () => {
    const service = new ReminderService(makeRepo([], []) as never, vi.fn());
    await expect(
      service.create(5, { timing: "BEFORE_START", offsetMinutes: 1, recipient: "ATTENDEES" })
    ).rejects.toThrow("between 5 minutes and 30 days");
  });

  it("won't edit a reminder that belongs to another event type", async () => {
    const service = new ReminderService(makeRepo([reminder({ eventTypeId: 99 })], []) as never, vi.fn());
    await expect(service.update(5, 10, { offsetMinutes: 30 })).rejects.toThrow("Reminder not found");
    await expect(service.delete(5, 10)).rejects.toThrow("Reminder not found");
  });
});
