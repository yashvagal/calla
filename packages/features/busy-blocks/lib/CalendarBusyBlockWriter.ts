import type { BusyBlockRepository } from "@calcom/features/busy-blocks/repositories/BusyBlockRepository";
import type {
  BlockOwner,
  BlockTarget,
  BlockTime,
  BusyBlockWriter,
} from "@calcom/features/busy-blocks/services/BusyBlockService";
import { getTranslation } from "@calcom/i18n/server";
import { ErrorCode } from "@calcom/lib/errorCodes";
import { ErrorWithCode } from "@calcom/lib/errors";
import type { Calendar, CalendarServiceEvent } from "@calcom/types/Calendar";
import type { CredentialForCalendarService } from "@calcom/types/Credential";

type GetCalendar = (credential: CredentialForCalendarService | null) => Promise<Calendar | null>;
type CredentialRepo = Pick<BusyBlockRepository, "findCredentialForCalendarService">;

export const BUSY_BLOCK_TITLE = "Busy";

// Writes blocks through the same calendar services as real bookings, so it works for every calendar
// app. The block has no guests (the calendar owner is the only attendee), a private visibility flag,
// and the calendar services send no updates.
export class CalendarBusyBlockWriter implements BusyBlockWriter {
  constructor(
    private readonly credentials: CredentialRepo,
    private readonly getCalendar: GetCalendar
  ) {}

  async create({ owner, target, time }: { owner: BlockOwner; target: BlockTarget; time: BlockTime }) {
    const calendar = await this.calendarFor(target);
    const created = await calendar.createEvent(
      await this.event(owner, target, time),
      target.credentialId,
      target.externalCalendarId
    );
    return created.uid || created.id;
  }

  // Calendar services look up the calendar for updates from the booking's destination calendars, which
  // a block does not have, so moving a block means writing a new one and deleting the old one.
  async update({
    owner,
    target,
    time,
    uid,
  }: {
    owner: BlockOwner;
    target: BlockTarget;
    time: BlockTime;
    uid: string;
  }) {
    const newUid = await this.create({ owner, target, time });
    await this.remove({ target, uid });
    return newUid;
  }

  async remove({ target, uid }: { target: BlockTarget; uid: string }) {
    const credential = await this.credentials.findCredentialForCalendarService({ id: target.credentialId });
    const calendar = await this.getCalendar(credential);
    // The account was disconnected: there is nothing left to delete from, so forget the block.
    if (!calendar) return;
    const event = await this.event({ id: 0, name: null, timeZone: "UTC", locale: null }, target, {
      start: new Date(0),
      end: new Date(0),
      bookingUid: uid,
    });
    try {
      await calendar.deleteEvent(uid, event, target.externalCalendarId);
    } catch (error) {
      if (!isGone(error)) throw error;
    }
  }

  private async calendarFor(target: BlockTarget) {
    const credential = await this.credentials.findCredentialForCalendarService({ id: target.credentialId });
    const calendar = await this.getCalendar(credential);
    if (!calendar) {
      throw new ErrorWithCode(
        ErrorCode.InternalServerError,
        `Busy block: no calendar service for credential ${target.credentialId}`
      );
    }
    return calendar;
  }

  private async event(
    owner: BlockOwner,
    target: BlockTarget,
    time: BlockTime
  ): Promise<CalendarServiceEvent> {
    const locale = owner.locale ?? "en";
    const translate = await getTranslation(locale, "common");
    return {
      type: "busy-block",
      title: BUSY_BLOCK_TITLE,
      startTime: time.start.toISOString(),
      endTime: time.end.toISOString(),
      organizer: {
        name: owner.name ?? BUSY_BLOCK_TITLE,
        email: target.externalCalendarId,
        timeZone: owner.timeZone,
        language: { translate, locale },
      },
      attendees: [],
      hideCalendarEventDetails: true,
      calendarDescription: "",
    };
  }
}

function isGone(error: unknown) {
  const status =
    typeof error === "object" && error !== null && "code" in error ? Number(error.code) : Number.NaN;
  return status === 404 || status === 410;
}
