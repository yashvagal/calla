import { describe, expect, it } from "vitest";
import { toFeedEvent } from "../lib/GoogleCalendarEventSource";
import type { BookingForEventRow, CalendarEventSource, FeedEventDto } from "./MinuetFeedService";
import { MAX_FEED_DAYS, MinuetFeedService, toCallaBooking } from "./MinuetFeedService";

const base: FeedEventDto = {
  id: "e1",
  iCalUid: "uid-1@google.com",
  calendarId: "work@x.com",
  title: "Standup",
  start: "2026-12-01T14:00:00Z",
  end: "2026-12-01T14:15:00Z",
  allDay: false,
  location: null,
  meetingUrl: null,
  description: null,
  organizerEmail: null,
  attendees: [],
};

function makeService(byCalendar: Record<string, FeedEventDto[] | Error>, busyIds: string[] = []) {
  const calls: { calendarId: string; from: Date; to: Date }[] = [];
  const source: CalendarEventSource = {
    async listEvents({ calendar, from, to }) {
      calls.push({ calendarId: calendar.calendarId, from, to });
      const result = byCalendar[calendar.calendarId];
      if (result instanceof Error) throw result;
      return result ?? [];
    },
  };
  const repo = {
    async findGoogleCalendars() {
      return Object.keys(byCalendar).map((externalId, i) => ({ externalId, credentialId: i + 1 }));
    },
    async findBusyBlockEventIds() {
      return busyIds;
    },
  };
  return { service: new MinuetFeedService(repo, source), calls };
}

describe("MinuetFeedService", () => {
  const now = new Date("2026-12-01T12:00:00Z");

  it("merges calendars, sorts by start and drops duplicates of the same meeting", async () => {
    const { service } = makeService({
      "work@x.com": [{ ...base, start: "2026-12-02T10:00:00Z", id: "late", iCalUid: "late" }, base],
      "me@gmail.com": [
        {
          ...base,
          id: "copy",
          calendarId: "me@gmail.com",
          attendees: [
            { email: "a@x.com", name: null, responseStatus: "accepted", organizer: false, self: false },
          ],
        },
      ],
    });
    const { events, failedCalendars } = await service.listEvents({
      userId: 1,
      now,
      pastDays: 1,
      nextDays: 7,
    });
    expect(failedCalendars).toBe(0);
    expect(events.map((e) => e.id)).toEqual(["copy", "late"]);
  });

  it("leaves out Calla busy blocks and meetings the person declined", async () => {
    const { service } = makeService(
      {
        "work@x.com": [
          { ...base, id: "busy", iCalUid: "busy" },
          {
            ...base,
            id: "declined",
            iCalUid: "declined",
            attendees: [
              { email: "me@x.com", name: null, responseStatus: "declined", organizer: false, self: true },
            ],
          },
          { ...base, id: "keep", iCalUid: "keep" },
        ],
      },
      ["busy"]
    );
    const { events } = await service.listEvents({ userId: 1, now, pastDays: 0, nextDays: 1 });
    expect(events.map((e) => e.id)).toEqual(["keep"]);
  });

  it("keeps going when one calendar fails and caps the window", async () => {
    const { service, calls } = makeService({ "a@x.com": new Error("token revoked"), "b@x.com": [base] });
    const { events, failedCalendars } = await service.listEvents({
      userId: 1,
      now,
      pastDays: -5,
      nextDays: 400,
    });
    expect(failedCalendars).toBe(1);
    expect(events).toHaveLength(1);
    const days = (calls[0].to.getTime() - now.getTime()) / 86_400_000;
    expect(days).toBe(MAX_FEED_DAYS);
    expect(calls[0].from.getTime()).toBe(now.getTime());
  });
});

const bookingRow: BookingForEventRow = {
  eventId: "e1",
  uid: "bk_1",
  title: "Intro between Yash and Ana",
  responses: {
    name: "Ana",
    email: "ana@x.com",
    company: "Acme",
    notes: "  Wants to talk pricing  ",
    topics: ["Billing", "", "Teams"],
    location: { value: "integrations:google:meet" },
    empty: "",
  },
  attendees: [{ name: "Ana", email: "ana@x.com" }],
  eventType: {
    title: "Intro call",
    bookingFields: [
      { name: "name", label: "Your name" },
      { name: "notes", label: "" },
      { name: "company", label: "Company" },
    ],
  },
};

describe("Calla bookings in the feed", () => {
  it("labels answers from the booking form, in its order, and skips contact fields and blanks", () => {
    expect(toCallaBooking(bookingRow, "https://calla.studiko.app")).toEqual({
      bookingUid: "bk_1",
      bookingUrl: "https://calla.studiko.app/booking/bk_1",
      eventTypeTitle: "Intro call",
      guests: [{ name: "Ana", email: "ana@x.com" }],
      answers: [
        { label: "Additional notes", value: "Wants to talk pricing" },
        { label: "Company", value: "Acme" },
        { label: "topics", value: "Billing, Teams" },
      ],
    });
  });

  it("copes with a booking whose event type was deleted", () => {
    const result = toCallaBooking({ ...bookingRow, eventType: null, responses: null }, "");
    expect(result.eventTypeTitle).toBeNull();
    expect(result.answers).toEqual([]);
  });

  it("attaches the booking to the matching event only", async () => {
    const source: CalendarEventSource = {
      async listEvents() {
        return [base, { ...base, id: "e2", iCalUid: "uid-2", start: "2026-12-01T15:00:00Z" }];
      },
    };
    const asked: string[][] = [];
    const repo = {
      async findGoogleCalendars() {
        return [{ externalId: "work@x.com", credentialId: 1 }];
      },
      async findBusyBlockEventIds() {
        return [];
      },
      async findBookingsByCalendarEventIds({ eventIds }: { userId: number; eventIds: string[] }) {
        asked.push(eventIds);
        return [bookingRow];
      },
    };
    const service = new MinuetFeedService(repo, source, "https://calla.studiko.app");
    const { events } = await service.listEvents({
      userId: 1,
      now: new Date("2026-12-01T12:00:00Z"),
      pastDays: 1,
      nextDays: 1,
    });
    expect(asked).toEqual([["e1", "e2"]]);
    expect(events[0].calla?.bookingUid).toBe("bk_1");
    expect(events[1].calla).toBeUndefined();
  });
});

describe("toFeedEvent", () => {
  it("maps a Google event with a Meet link and attendees", () => {
    const event = toFeedEvent(
      {
        id: "g1",
        iCalUID: "g1@google.com",
        summary: " Weekly sync ",
        start: { dateTime: "2026-12-03T15:00:00-05:00" },
        end: { dateTime: "2026-12-03T15:30:00-05:00" },
        hangoutLink: "https://meet.google.com/abc-defg-hij",
        attendees: [
          { email: "a@x.com", displayName: "Ann", responseStatus: "accepted", organizer: true },
          { email: "me@x.com", self: true, responseStatus: "weird" },
          { displayName: "No email" },
        ],
      },
      "me@x.com"
    );
    expect(event).toMatchObject({
      title: "Weekly sync",
      allDay: false,
      meetingUrl: "https://meet.google.com/abc-defg-hij",
    });
    expect(event?.attendees).toEqual([
      { email: "a@x.com", name: "Ann", responseStatus: "accepted", organizer: true, self: false },
      { email: "me@x.com", name: null, responseStatus: null, organizer: false, self: true },
    ]);
  });

  it("finds a Zoom link in the location, handles all-day events and skips cancelled ones", () => {
    const allDay = toFeedEvent(
      {
        id: "d",
        start: { date: "2026-12-04" },
        end: { date: "2026-12-05" },
        location: "https://us02web.zoom.us/j/123 room",
      },
      "c"
    );
    expect(allDay).toMatchObject({
      allDay: true,
      start: "2026-12-04T00:00:00",
      meetingUrl: "https://us02web.zoom.us/j/123",
    });
    expect(
      toFeedEvent(
        { id: "x", status: "cancelled", start: { date: "2026-12-04" }, end: { date: "2026-12-05" } },
        "c"
      )
    ).toBeNull();
    expect(
      toFeedEvent(
        {
          id: "y",
          summary: "",
          start: { dateTime: "2026-12-04T10:00:00Z" },
          end: { dateTime: "2026-12-04T11:00:00Z" },
        },
        "c"
      )?.title
    ).toBe("Untitled meeting");
  });
});
