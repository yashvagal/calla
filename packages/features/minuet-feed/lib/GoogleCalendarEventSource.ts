import type { getCalendar as GetCalendarFn } from "@calcom/app-store/_utils/getCalendar";
import { ErrorCode } from "@calcom/lib/errorCodes";
import { ErrorWithCode } from "@calcom/lib/errors";
import type { calendar_v3 } from "@googleapis/calendar";
import type { MinuetFeedRepository } from "../repositories/MinuetFeedRepository";
import type {
  CalendarEventSource,
  CalendarRef,
  FeedAttendeeDto,
  FeedEventDto,
} from "../services/MinuetFeedService";

type CredentialLookup = Pick<MinuetFeedRepository, "findCredentialForCalendarService">;

type WithAuthedCalendar = { authedCalendar(): Promise<calendar_v3.Calendar> };

function hasAuthedCalendar(value: unknown): value is WithAuthedCalendar {
  return typeof value === "object" && value !== null && "authedCalendar" in value;
}

const MAX_DESCRIPTION = 4000;
const MAX_EVENTS_PER_CALENDAR = 250;

export class GoogleCalendarEventSource implements CalendarEventSource {
  constructor(
    private readonly credentials: CredentialLookup,
    private readonly getCalendar: typeof GetCalendarFn
  ) {}

  async listEvents({ calendar, from, to }: { calendar: CalendarRef; from: Date; to: Date }) {
    const credential = await this.credentials.findCredentialForCalendarService({ id: calendar.credentialId });
    const service = await this.getCalendar(credential);
    if (!hasAuthedCalendar(service)) {
      throw new ErrorWithCode(
        ErrorCode.InternalServerError,
        `Minuet feed: credential ${calendar.credentialId} is not a Google calendar`
      );
    }
    const client = await service.authedCalendar();
    const response = await client.events.list({
      calendarId: calendar.calendarId,
      timeMin: from.toISOString(),
      timeMax: to.toISOString(),
      singleEvents: true,
      orderBy: "startTime",
      maxResults: MAX_EVENTS_PER_CALENDAR,
      fields:
        "items(id,iCalUID,status,summary,start,end,location,hangoutLink,conferenceData(entryPoints(entryPointType,uri)),description,organizer/email,attendees(email,displayName,responseStatus,organizer,self),transparency)",
    });
    const events: FeedEventDto[] = [];
    for (const item of response.data.items ?? []) {
      const event = toFeedEvent(item, calendar.calendarId);
      if (event) events.push(event);
    }
    return events;
  }
}

export function toFeedEvent(item: calendar_v3.Schema$Event, calendarId: string): FeedEventDto | null {
  if (!item.id || item.status === "cancelled") return null;
  const start = item.start?.dateTime ?? (item.start?.date ? `${item.start.date}T00:00:00` : null);
  const end = item.end?.dateTime ?? (item.end?.date ? `${item.end.date}T00:00:00` : null);
  if (!start || !end) return null;
  return {
    id: item.id,
    iCalUid: item.iCalUID ?? null,
    calendarId,
    title: item.summary?.trim() || "Untitled meeting",
    start,
    end,
    allDay: !item.start?.dateTime,
    location: item.location ?? null,
    meetingUrl: meetingUrlOf(item),
    description: item.description ? item.description.slice(0, MAX_DESCRIPTION) : null,
    organizerEmail: item.organizer?.email ?? null,
    attendees: (item.attendees ?? []).filter((a) => !!a.email).map(toAttendee),
  };
}

function toAttendee(attendee: calendar_v3.Schema$EventAttendee): FeedAttendeeDto {
  const status = attendee.responseStatus;
  return {
    email: attendee.email ?? "",
    name: attendee.displayName ?? null,
    responseStatus:
      status === "accepted" || status === "declined" || status === "tentative" || status === "needsAction"
        ? status
        : null,
    organizer: !!attendee.organizer,
    self: !!attendee.self,
  };
}

function meetingUrlOf(item: calendar_v3.Schema$Event): string | null {
  if (item.hangoutLink) return item.hangoutLink;
  const video = item.conferenceData?.entryPoints?.find((entry) => entry.entryPointType === "video");
  if (video?.uri) return video.uri;
  const inText = `${item.location ?? ""} ${item.description ?? ""}`.match(
    /https:\/\/[^\s"<>]*(zoom\.us|teams\.microsoft\.com|meet\.google\.com|webex\.com|whereby\.com)[^\s"<>]*/i
  );
  return inText ? inText[0] : null;
}
