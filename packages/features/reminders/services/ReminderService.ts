import type {
  EventTypeReminderRepository,
  ReminderInput,
} from "@calcom/features/reminders/repositories/EventTypeReminderRepository";
import { ErrorCode } from "@calcom/lib/errorCodes";
import { ErrorWithCode } from "@calcom/lib/errors";

export const MIN_OFFSET_MINUTES = 5;
export const MAX_OFFSET_MINUTES = 30 * 24 * 60;
// A follow-up that is more than this late (server down, reminder added later) is dropped
// rather than sent days after the meeting.
const AFTER_END_GRACE_MS = 24 * 60 * 60 * 1000;
const BATCH_PER_REMINDER = 200;

type Repo = Pick<
  EventTypeReminderRepository,
  | "findByEventTypeId"
  | "findById"
  | "findAllEnabled"
  | "create"
  | "update"
  | "delete"
  | "findDueBookings"
  | "claimSend"
>;

type DueBooking = Awaited<ReturnType<Repo["findDueBookings"]>>[number];
type EnabledReminder = Awaited<ReturnType<Repo["findAllEnabled"]>>[number];

export type ReminderEmail = {
  to: string;
  recipientName: string;
  timeZone: string;
  locale: string;
  subject: string;
  message: string | null;
  timing: EnabledReminder["timing"];
  eventTitle: string;
  hostName: string;
  startTime: Date;
  endTime: Date;
  location: string | null;
  bookingUid: string;
};

export type SendReminderEmail = (email: ReminderEmail) => Promise<void>;

function validate(data: Partial<ReminderInput>) {
  if (data.offsetMinutes !== undefined) {
    if (
      !Number.isInteger(data.offsetMinutes) ||
      data.offsetMinutes < MIN_OFFSET_MINUTES ||
      data.offsetMinutes > MAX_OFFSET_MINUTES
    ) {
      throw new ErrorWithCode(ErrorCode.BadRequest, "Pick a time between 5 minutes and 30 days");
    }
  }
  if (data.subject && data.subject.length > 200)
    throw new ErrorWithCode(ErrorCode.BadRequest, "Subject is too long");
  if (data.message && data.message.length > 2000)
    throw new ErrorWithCode(ErrorCode.BadRequest, "Message is too long");
}

export class ReminderService {
  constructor(
    private readonly repo: Repo,
    private readonly send: SendReminderEmail
  ) {}

  list(eventTypeId: number) {
    return this.repo.findByEventTypeId({ eventTypeId });
  }

  async create(eventTypeId: number, data: ReminderInput) {
    validate(data);
    return this.repo.create({ eventTypeId, data: this.clean(data) });
  }

  async update(eventTypeId: number, id: number, data: Partial<ReminderInput>) {
    await this.requireOwned(eventTypeId, id);
    validate(data);
    return this.repo.update({ id, data: this.clean(data) });
  }

  async delete(eventTypeId: number, id: number) {
    await this.requireOwned(eventTypeId, id);
    await this.repo.delete({ id });
  }

  async runDue(now: Date = new Date()) {
    const reminders = await this.repo.findAllEnabled();
    let sent = 0;
    let skipped = 0;

    for (const reminder of reminders) {
      const offsetMs = reminder.offsetMinutes * 60_000;
      const isBefore = reminder.timing === "BEFORE_START";
      const bookings = await this.repo.findDueBookings({
        reminderId: reminder.id,
        eventTypeId: reminder.eventTypeId,
        anchor: isBefore ? "startTime" : "endTime",
        windowStart: isBefore ? now : new Date(now.getTime() - offsetMs - AFTER_END_GRACE_MS),
        windowEnd: isBefore ? new Date(now.getTime() + offsetMs) : new Date(now.getTime() - offsetMs),
        limit: BATCH_PER_REMINDER,
      });

      for (const booking of bookings) {
        if (!(await this.repo.claimSend({ reminderId: reminder.id, bookingId: booking.id }))) continue;
        // Booked inside the reminder window: the confirmation email just went out, so a
        // "reminder" would be noise. The claim above keeps it from being checked again.
        if (isBefore && booking.createdAt.getTime() > booking.startTime.getTime() - offsetMs) {
          skipped++;
          continue;
        }
        for (const email of this.buildEmails(reminder, booking)) {
          await this.send(email);
          sent++;
        }
      }
    }

    return { reminders: reminders.length, sent, skipped };
  }

  private buildEmails(reminder: EnabledReminder, booking: DueBooking): ReminderEmail[] {
    const hostName = booking.user?.name ?? reminder.eventType.team?.name ?? "";
    const recipients: { email: string; name: string; timeZone: string; locale: string | null }[] = [];
    if (reminder.recipient !== "HOST") recipients.push(...booking.attendees);
    if (reminder.recipient !== "ATTENDEES" && booking.user) {
      recipients.push({
        email: booking.user.email,
        name: booking.user.name ?? "",
        timeZone: booking.user.timeZone,
        locale: booking.user.locale,
      });
    }

    const seen = new Set<string>();
    return recipients
      .filter((r) => {
        const key = r.email.toLowerCase();
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .map((r) => ({
        to: r.email,
        recipientName: r.name,
        timeZone: r.timeZone,
        locale: r.locale ?? "en",
        subject: reminder.subject?.trim() || "",
        message: reminder.message?.trim() || null,
        timing: reminder.timing,
        eventTitle: booking.title || reminder.eventType.title,
        hostName,
        startTime: booking.startTime,
        endTime: booking.endTime,
        location: booking.location,
        bookingUid: booking.uid,
      }));
  }

  private clean(data: Partial<ReminderInput>): Partial<ReminderInput> & ReminderInput {
    return {
      ...data,
      subject: data.subject === undefined ? undefined : data.subject?.trim() || null,
      message: data.message === undefined ? undefined : data.message?.trim() || null,
    } as Partial<ReminderInput> & ReminderInput;
  }

  private async requireOwned(eventTypeId: number, id: number) {
    const reminder = await this.repo.findById({ id });
    if (!reminder || reminder.eventTypeId !== eventTypeId) {
      throw new ErrorWithCode(ErrorCode.NotFound, "Reminder not found");
    }
  }
}
