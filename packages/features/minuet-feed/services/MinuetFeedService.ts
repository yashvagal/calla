import logger from "@calcom/lib/logger";

const log = logger.getSubLogger({ prefix: ["MinuetFeedService"] });

export type FeedAttendeeDto = {
  email: string;
  name: string | null;
  responseStatus: "accepted" | "declined" | "tentative" | "needsAction" | null;
  organizer: boolean;
  self: boolean;
};

export type FeedEventDto = {
  id: string;
  iCalUid: string | null;
  calendarId: string;
  title: string;
  start: string;
  end: string;
  allDay: boolean;
  location: string | null;
  meetingUrl: string | null;
  description: string | null;
  organizerEmail: string | null;
  attendees: FeedAttendeeDto[];
  // Set when the event is a Calla booking the person hosts.
  calla?: CallaBookingDto;
};

export type CallaBookingDto = {
  bookingUid: string;
  bookingUrl: string;
  eventTypeTitle: string | null;
  guests: { name: string; email: string }[];
  answers: { label: string; value: string }[];
};

export type BookingForEventRow = {
  eventId: string;
  uid: string;
  title: string;
  responses: unknown;
  attendees: { name: string; email: string }[];
  eventType: { title: string; bookingFields: unknown } | null;
};

export type CalendarRef = { credentialId: number; calendarId: string };

export interface CalendarEventSource {
  listEvents(args: { calendar: CalendarRef; from: Date; to: Date }): Promise<FeedEventDto[]>;
}

type Repo = {
  findGoogleCalendars(args: {
    userId: number;
  }): Promise<{ externalId: string; credentialId: number | null }[]>;
  findBusyBlockEventIds(args: { credentialIds: number[] }): Promise<string[]>;
  findBookingsByCalendarEventIds?(args: {
    userId: number;
    eventIds: string[];
  }): Promise<BookingForEventRow[]>;
};

export const MAX_FEED_DAYS = 31;
const DAY_MS = 24 * 60 * 60 * 1000;

export class MinuetFeedService {
  constructor(
    private readonly repo: Repo,
    private readonly source: CalendarEventSource,
    private readonly webappUrl: string = ""
  ) {}

  // One merged, de-duplicated list across all of the person's Google calendars. A meeting that sits on
  // two connected calendars (an invite to both a work and a personal account) shows once.
  async listEvents({
    userId,
    now = new Date(),
    pastDays,
    nextDays,
  }: {
    userId: number;
    now?: Date;
    pastDays: number;
    nextDays: number;
  }): Promise<{ events: FeedEventDto[]; failedCalendars: number }> {
    const from = new Date(now.getTime() - clampDays(pastDays) * DAY_MS);
    const to = new Date(now.getTime() + clampDays(nextDays) * DAY_MS);
    const rows = await this.repo.findGoogleCalendars({ userId });
    const calendars = uniqueCalendars(rows);
    const credentialIds = Array.from(new Set(calendars.map((calendar) => calendar.credentialId)));
    const busyBlockIds = new Set(await this.repo.findBusyBlockEventIds({ credentialIds }));

    let failedCalendars = 0;
    const lists = await Promise.all(
      calendars.map(async (calendar) => {
        try {
          return await this.source.listEvents({ calendar, from, to });
        } catch (error) {
          failedCalendars++;
          log.warn("Could not read a calendar for Minuet", { error: String(error) });
          return [];
        }
      })
    );

    const seen = new Map<string, FeedEventDto>();
    for (const event of lists.flat()) {
      if (busyBlockIds.has(event.id)) continue;
      if (isDeclinedBySelf(event)) continue;
      const key = event.iCalUid ? `${event.iCalUid}|${event.start}` : `${event.calendarId}|${event.id}`;
      const existing = seen.get(key);
      if (!existing || event.attendees.length > existing.attendees.length) seen.set(key, event);
    }
    const events = Array.from(seen.values()).sort((a, b) => a.start.localeCompare(b.start));
    if (this.repo.findBookingsByCalendarEventIds && events.length > 0) {
      const bookings = await this.repo.findBookingsByCalendarEventIds({
        userId,
        eventIds: events.map((event) => event.id),
      });
      const byEvent = new Map(bookings.map((row) => [row.eventId, row]));
      for (const event of events) {
        const row = byEvent.get(event.id);
        if (row) event.calla = toCallaBooking(row, this.webappUrl);
      }
    }
    return { events, failedCalendars };
  }
}

// Fields Minuet already gets elsewhere (guests, location) or that aren't worth showing.
const SKIPPED_FIELDS = new Set(["name", "email", "guests", "location", "rescheduleReason"]);
const DEFAULT_LABELS: Record<string, string> = {
  notes: "Additional notes",
  attendeePhoneNumber: "Phone",
  title: "What is this meeting about?",
};

function answerText(value: unknown): string | null {
  if (typeof value === "string") return value.trim() || null;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) {
    const parts = value.filter((part) => typeof part === "string" && part.trim());
    return parts.length ? parts.join(", ") : null;
  }
  return null;
}

export function toCallaBooking(row: BookingForEventRow, webappUrl: string): CallaBookingDto {
  const responses =
    row.responses && typeof row.responses === "object" ? (row.responses as Record<string, unknown>) : {};
  const fields = Array.isArray(row.eventType?.bookingFields)
    ? (row.eventType?.bookingFields as { name?: string; label?: string }[])
    : [];
  const labels = new Map(fields.flatMap((field) => (field.name ? [[field.name, field.label ?? ""]] : [])));
  const order = [...fields.flatMap((field) => (field.name ? [field.name] : [])), ...Object.keys(responses)];
  const answers: CallaBookingDto["answers"] = [];
  for (const name of Array.from(new Set(order))) {
    if (SKIPPED_FIELDS.has(name)) continue;
    const value = answerText(responses[name]);
    if (!value) continue;
    answers.push({ label: labels.get(name) || DEFAULT_LABELS[name] || name, value: value.slice(0, 2000) });
  }
  return {
    bookingUid: row.uid,
    bookingUrl: `${webappUrl}/booking/${row.uid}`,
    eventTypeTitle: row.eventType?.title ?? null,
    guests: row.attendees.map((attendee) => ({ name: attendee.name, email: attendee.email })),
    answers,
  };
}

function clampDays(days: number) {
  if (!Number.isFinite(days) || days < 0) return 0;
  return Math.min(Math.floor(days), MAX_FEED_DAYS);
}

function uniqueCalendars(rows: { externalId: string; credentialId: number | null }[]): CalendarRef[] {
  const unique = new Map<string, CalendarRef>();
  for (const row of rows) {
    if (row.credentialId === null) continue;
    unique.set(`${row.credentialId}|${row.externalId}`, {
      credentialId: row.credentialId,
      calendarId: row.externalId,
    });
  }
  return Array.from(unique.values());
}

function isDeclinedBySelf(event: FeedEventDto) {
  return event.attendees.some((attendee) => attendee.self && attendee.responseStatus === "declined");
}
