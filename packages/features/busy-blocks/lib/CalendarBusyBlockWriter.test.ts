import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@calcom/i18n/server", () => ({ getTranslation: vi.fn(async () => (key: string) => key) }));

import { BUSY_BLOCK_TITLE, CalendarBusyBlockWriter } from "./CalendarBusyBlockWriter";

const owner = { id: 1, name: "Yash", timeZone: "America/New_York", locale: "en" };
const target = { credentialId: 20, externalCalendarId: "yash.vagal@gmail.com" };
const time = {
  start: new Date("2026-12-02T15:00:00Z"),
  end: new Date("2026-12-02T15:30:00Z"),
  bookingUid: "booking-7",
};

function setup({ withCalendar = true } = {}) {
  const calendar = {
    createEvent: vi.fn(async () => ({ uid: "", id: "evt-1" })),
    updateEvent: vi.fn(),
    deleteEvent: vi.fn(async () => undefined),
    getAvailability: vi.fn(),
    listCalendars: vi.fn(),
  };
  const credentials = { findCredentialForCalendarService: vi.fn(async () => ({ id: 20 })) };
  const getCalendar = vi.fn(async () => (withCalendar ? calendar : null));
  type Deps = ConstructorParameters<typeof CalendarBusyBlockWriter>;
  const writer = new CalendarBusyBlockWriter(
    credentials as unknown as Deps[0],
    getCalendar as unknown as Deps[1]
  );
  return { calendar, credentials, getCalendar, writer };
}

describe("CalendarBusyBlockWriter", () => {
  beforeEach(() => vi.clearAllMocks());

  it("writes a private Busy event with no guests on the target calendar", async () => {
    const { calendar, writer } = setup();
    const uid = await writer.create({ owner, target, time });
    expect(uid).toBe("evt-1");
    const [event, credentialId, externalCalendarId] = calendar.createEvent.mock.calls[0] as unknown as [
      {
        title: string;
        attendees: unknown[];
        hideCalendarEventDetails: boolean;
        organizer: { email: string };
        startTime: string;
      },
      number,
      string,
    ];
    expect(event.title).toBe(BUSY_BLOCK_TITLE);
    expect(event.attendees).toEqual([]);
    expect(event.hideCalendarEventDetails).toBe(true);
    expect(event.organizer.email).toBe("yash.vagal@gmail.com");
    expect(event.startTime).toBe("2026-12-02T15:00:00.000Z");
    expect(credentialId).toBe(20);
    expect(externalCalendarId).toBe("yash.vagal@gmail.com");
  });

  it("moves a block by writing the new one before deleting the old one", async () => {
    const { calendar, writer } = setup();
    const uid = await writer.update({ owner, target, time, uid: "old" });
    expect(uid).toBe("evt-1");
    expect(calendar.deleteEvent).toHaveBeenCalledWith("old", expect.anything(), "yash.vagal@gmail.com");
    expect(calendar.createEvent.mock.invocationCallOrder[0]).toBeLessThan(
      calendar.deleteEvent.mock.invocationCallOrder[0]
    );
  });

  it("treats an already deleted event as removed", async () => {
    const { calendar, writer } = setup();
    calendar.deleteEvent.mockRejectedValueOnce({ code: 410 });
    await expect(writer.remove({ target, uid: "gone" })).resolves.toBeUndefined();
  });

  it("passes other delete errors on so the block is retried", async () => {
    const { calendar, writer } = setup();
    calendar.deleteEvent.mockRejectedValueOnce({ code: 500 });
    await expect(writer.remove({ target, uid: "x" })).rejects.toEqual({ code: 500 });
  });

  it("forgets a block when its account is no longer connected", async () => {
    const { writer } = setup({ withCalendar: false });
    await expect(writer.remove({ target, uid: "x" })).resolves.toBeUndefined();
  });

  it("refuses to create a block without a calendar service", async () => {
    const { writer } = setup({ withCalendar: false });
    await expect(writer.create({ owner, target, time })).rejects.toThrow("no calendar service");
  });
});
