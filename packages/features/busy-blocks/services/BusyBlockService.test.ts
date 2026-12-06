import { BookingStatus } from "@calcom/prisma/enums";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BusyBlockWriter } from "./BusyBlockService";
import { BusyBlockService, HORIZON_DAYS } from "./BusyBlockService";

const NOW = new Date("2026-12-01T12:00:00Z");
const owner = {
  id: 1,
  email: "yash@nightingalesolution.com",
  name: "Yash",
  timeZone: "America/New_York",
  locale: "en",
};
const NIGHTINGALE = 10;
const GMAIL = 20;
const CURANOSTICS = 30;

type Reference = {
  id: number;
  type: string;
  uid: string;
  credentialId: number | null;
  externalCalendarId: string | null;
  meetingId: string | null;
};

function booking(overrides: Partial<{ id: number; status: BookingStatus; start: string; end: string }> = {}) {
  const start = new Date(overrides.start ?? "2026-12-02T15:00:00Z");
  const end = new Date(overrides.end ?? "2026-12-02T15:30:00Z");
  return {
    id: overrides.id ?? 7,
    uid: "booking-7",
    status: overrides.status ?? BookingStatus.ACCEPTED,
    startTime: start,
    endTime: end,
    references: [] as Reference[],
  };
}

function stampFor(b: ReturnType<typeof booking>) {
  return `${b.id}:${b.startTime.getTime()}:${b.endTime.getTime()}`;
}

const realEvent: Reference = {
  id: 100,
  type: "google_calendar",
  uid: "real",
  credentialId: NIGHTINGALE,
  externalCalendarId: "yash@nightingalesolution.com",
  meetingId: null,
};

function setup({
  optedIn = [owner],
  leftovers = [] as (typeof owner)[],
  calendars = [
    { integration: "google_calendar", externalId: "yash@nightingalesolution.com", credentialId: NIGHTINGALE },
    { integration: "google_calendar", externalId: "yash.vagal@gmail.com", credentialId: GMAIL },
    { integration: "google_calendar", externalId: "yash@curanostics.health", credentialId: CURANOSTICS },
  ] as { integration: string; externalId: string; credentialId: number | null }[],
  bookings = [] as ReturnType<typeof booking>[],
} = {}) {
  let nextUid = 0;
  const repo = {
    findOptedInUsers: vi.fn().mockResolvedValue(optedIn),
    findUsersWithUpcomingBlocks: vi.fn().mockResolvedValue(leftovers),
    findConflictCalendars: vi.fn().mockResolvedValue(calendars),
    findCredentialIds: vi.fn().mockResolvedValue([NIGHTINGALE, GMAIL, CURANOSTICS]),
    findBookingsToSync: vi.fn().mockResolvedValue(bookings),
    createReference: vi.fn().mockResolvedValue(undefined),
    updateReference: vi.fn().mockResolvedValue(undefined),
    deleteReference: vi.fn().mockResolvedValue(undefined),
  };
  const writer = {
    create: vi.fn(async () => `block-${++nextUid}`),
    update: vi.fn(async () => `block-${++nextUid}`),
    remove: vi.fn(async () => undefined),
  } satisfies BusyBlockWriter;
  return { repo, writer, service: new BusyBlockService(repo, writer) };
}

describe("BusyBlockService", () => {
  beforeEach(() => vi.clearAllMocks());

  it("blocks every other connected account but not the one holding the real event", async () => {
    const b = booking();
    b.references = [realEvent];
    const { repo, writer, service } = setup({ bookings: [b] });

    const result = await service.runDue(NOW);

    expect(writer.create).toHaveBeenCalledTimes(2);
    const targets = writer.create.mock.calls.map(([args]) => args.target.credentialId);
    expect(targets.sort()).toEqual([GMAIL, CURANOSTICS]);
    expect(repo.createReference).toHaveBeenCalledWith(
      expect.objectContaining({ bookingId: 7, credentialId: GMAIL, meetingId: stampFor(b) })
    );
    expect(result).toMatchObject({ users: 1, created: 2, updated: 0, removed: 0, failed: 0 });
  });

  it("looks for bookings from now until the horizon", async () => {
    const { repo, service } = setup();
    await service.runDue(NOW);
    const until = new Date(NOW.getTime() + HORIZON_DAYS * 24 * 60 * 60 * 1000);
    expect(repo.findBookingsToSync).toHaveBeenCalledWith({
      userId: 1,
      email: "yash@nightingalesolution.com",
      credentialIds: [NIGHTINGALE, GMAIL, CURANOSTICS],
      from: NOW,
      until,
    });
  });

  it("blocks all connected accounts when the booking has no calendar event", async () => {
    const { writer, service } = setup({ bookings: [booking()] });
    await service.runDue(NOW);
    expect(writer.create).toHaveBeenCalledTimes(3);
  });

  it("does nothing when blocks already match", async () => {
    const b = booking();
    b.references = [
      realEvent,
      {
        id: 1,
        type: "busy_block",
        uid: "g",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: stampFor(b),
      },
      {
        id: 2,
        type: "busy_block",
        uid: "c",
        credentialId: CURANOSTICS,
        externalCalendarId: "yash@curanostics.health",
        meetingId: stampFor(b),
      },
    ];
    const { writer, repo, service } = setup({ bookings: [b] });
    const result = await service.runDue(NOW);
    expect(writer.create).not.toHaveBeenCalled();
    expect(writer.update).not.toHaveBeenCalled();
    expect(writer.remove).not.toHaveBeenCalled();
    expect(repo.deleteReference).not.toHaveBeenCalled();
    expect(result.failed).toBe(0);
  });

  it("moves a block when the booking time changed", async () => {
    const b = booking();
    b.references = [
      realEvent,
      {
        id: 1,
        type: "busy_block",
        uid: "old",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: "7:1:2",
      },
    ];
    const { writer, repo, service } = setup({
      bookings: [b],
      calendars: [
        { integration: "google_calendar", externalId: "yash.vagal@gmail.com", credentialId: GMAIL },
      ],
    });
    const result = await service.runDue(NOW);
    expect(writer.update).toHaveBeenCalledWith(expect.objectContaining({ uid: "old" }));
    expect(repo.updateReference).toHaveBeenCalledWith({ id: 1, uid: "block-1", meetingId: stampFor(b) });
    expect(result.updated).toBe(1);
  });

  it("removes blocks from cancelled bookings", async () => {
    const b = booking({ status: BookingStatus.CANCELLED });
    b.references = [
      {
        id: 1,
        type: "busy_block",
        uid: "g",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: stampFor(b),
      },
    ];
    const { writer, repo, service } = setup({ bookings: [b] });
    const result = await service.runDue(NOW);
    expect(writer.remove).toHaveBeenCalledWith({
      target: { credentialId: GMAIL, externalCalendarId: "yash.vagal@gmail.com" },
      uid: "g",
    });
    expect(repo.deleteReference).toHaveBeenCalledWith({ id: 1 });
    expect(writer.create).not.toHaveBeenCalled();
    expect(result.removed).toBe(1);
  });

  it("removes blocks for a calendar that is no longer checked for conflicts", async () => {
    const b = booking();
    b.references = [
      realEvent,
      {
        id: 1,
        type: "busy_block",
        uid: "g",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: stampFor(b),
      },
    ];
    const { writer, service } = setup({
      bookings: [b],
      calendars: [
        {
          integration: "google_calendar",
          externalId: "yash@nightingalesolution.com",
          credentialId: NIGHTINGALE,
        },
      ],
    });
    await service.runDue(NOW);
    expect(writer.remove).toHaveBeenCalledTimes(1);
    expect(writer.create).not.toHaveBeenCalled();
  });

  it("forgets a block whose account was disconnected without calling the calendar", async () => {
    const b = booking({ status: BookingStatus.CANCELLED });
    b.references = [
      {
        id: 1,
        type: "busy_block",
        uid: "g",
        credentialId: null,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: stampFor(b),
      },
    ];
    const { writer, repo, service } = setup({ bookings: [b] });
    await service.runDue(NOW);
    expect(writer.remove).not.toHaveBeenCalled();
    expect(repo.deleteReference).toHaveBeenCalledWith({ id: 1 });
  });

  it("drops copied references from a rescheduled booking without touching their events", async () => {
    const b = booking({ id: 8 });
    b.references = [
      realEvent,
      {
        id: 1,
        type: "busy_block",
        uid: "g",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: "7:1:2",
      },
    ];
    const { writer, repo, service } = setup({
      bookings: [b],
      calendars: [
        { integration: "google_calendar", externalId: "yash.vagal@gmail.com", credentialId: GMAIL },
      ],
    });
    await service.runDue(NOW);
    expect(repo.deleteReference).toHaveBeenCalledWith({ id: 1 });
    expect(writer.remove).not.toHaveBeenCalled();
    expect(writer.create).toHaveBeenCalledTimes(1);
  });

  it("removes a duplicate block on the same calendar", async () => {
    const b = booking();
    const gmail = { credentialId: GMAIL, externalCalendarId: "yash.vagal@gmail.com" };
    b.references = [
      realEvent,
      { id: 1, type: "busy_block", uid: "a", ...gmail, meetingId: stampFor(b) },
      { id: 2, type: "busy_block", uid: "b", ...gmail, meetingId: stampFor(b) },
    ];
    const { writer, service } = setup({
      bookings: [b],
      calendars: [
        { integration: "google_calendar", externalId: "yash.vagal@gmail.com", credentialId: GMAIL },
      ],
    });
    await service.runDue(NOW);
    expect(writer.remove).toHaveBeenCalledTimes(1);
    expect(writer.remove).toHaveBeenCalledWith(expect.objectContaining({ uid: "b" }));
  });

  it("clears blocks for users who turned the setting off", async () => {
    const b = booking();
    b.references = [
      realEvent,
      {
        id: 1,
        type: "busy_block",
        uid: "g",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: stampFor(b),
      },
    ];
    const { writer, repo, service } = setup({ optedIn: [], leftovers: [owner], bookings: [b] });
    const result = await service.runDue(NOW);
    expect(repo.findConflictCalendars).not.toHaveBeenCalled();
    expect(writer.remove).toHaveBeenCalledTimes(1);
    expect(result).toMatchObject({ users: 1, removed: 1 });
  });

  it("does not process an opted-in user twice", async () => {
    const { repo, service } = setup({ leftovers: [owner] });
    await service.runDue(NOW);
    expect(repo.findBookingsToSync).toHaveBeenCalledTimes(1);
  });

  it("skips conflict calendars without an account and repeated calendars", async () => {
    const { writer, service } = setup({
      bookings: [booking()],
      calendars: [
        { integration: "google_calendar", externalId: "x", credentialId: null },
        { integration: "google_calendar", externalId: "yash.vagal@gmail.com", credentialId: GMAIL },
        { integration: "google_calendar", externalId: "yash.vagal@gmail.com", credentialId: GMAIL },
      ],
    });
    await service.runDue(NOW);
    expect(writer.create).toHaveBeenCalledTimes(1);
  });

  it("keeps going when one calendar call fails and counts the failure", async () => {
    const { writer, repo, service } = setup({ bookings: [booking()] });
    writer.create.mockRejectedValueOnce(new Error("Google said no"));
    const result = await service.runDue(NOW);
    expect(writer.create).toHaveBeenCalledTimes(3);
    expect(repo.createReference).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ created: 2, failed: 1 });
  });

  it("keeps the reference when removing from the calendar fails, so it is retried", async () => {
    const b = booking({ status: BookingStatus.CANCELLED });
    b.references = [
      {
        id: 1,
        type: "busy_block",
        uid: "g",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: stampFor(b),
      },
    ];
    const { writer, repo, service } = setup({ bookings: [b] });
    writer.remove.mockRejectedValueOnce(new Error("timeout"));
    const result = await service.runDue(NOW);
    expect(repo.deleteReference).not.toHaveBeenCalled();
    expect(result.failed).toBe(1);
  });

  it("leaves another person's blocks on a shared team booking alone", async () => {
    const b = booking({ status: BookingStatus.CANCELLED });
    b.references = [
      {
        id: 1,
        type: "busy_block",
        uid: "theirs",
        credentialId: 99,
        externalCalendarId: "gokul@x.com",
        meetingId: stampFor(b),
      },
      {
        id: 2,
        type: "busy_block",
        uid: "mine",
        credentialId: GMAIL,
        externalCalendarId: "yash.vagal@gmail.com",
        meetingId: stampFor(b),
      },
    ];
    const { writer, repo, service } = setup({ bookings: [b] });
    await service.runDue(NOW);
    expect(writer.remove).toHaveBeenCalledTimes(1);
    expect(writer.remove).toHaveBeenCalledWith(expect.objectContaining({ uid: "mine" }));
    expect(repo.deleteReference).not.toHaveBeenCalledWith({ id: 1 });
  });
});
