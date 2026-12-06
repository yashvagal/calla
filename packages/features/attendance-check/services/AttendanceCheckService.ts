import { ATTENDANCE_SKIPPED as SKIPPED } from "@calcom/features/attendance-check/lib/constants";
import type { AttendanceCheckRepository } from "@calcom/features/attendance-check/repositories/AttendanceCheckRepository";

const HOUR_MS = 60 * 60 * 1000;
// Guests are asked about a day ahead. The cron runs every 15 minutes, so a 20-26 hour window catches
// every booking once even if a run or two is missed.
export const ASK_FROM_MS = 20 * HOUR_MS;
export const ASK_TO_MS = 26 * HOUR_MS;
// Someone who booked within the last day just got a confirmation email; asking again would be noise.
export const RECENTLY_BOOKED_MS = 24 * HOUR_MS;
// No answer by 3 hours before the start: tell the host while there's still time to fill the slot.
export const ALERT_BEFORE_MS = 3 * HOUR_MS;
const BATCH = 200;

type Repo = Pick<
  AttendanceCheckRepository,
  "findNotAsked" | "findUnconfirmed" | "markAsked" | "markHostNotified"
>;
type Booking = Awaited<ReturnType<Repo["findNotAsked"]>>[number];

export type AttendanceEmailBase = {
  to: string;
  recipientName: string;
  timeZone: string;
  locale: string;
  eventTitle: string;
  startTime: Date;
  endTime: Date;
  bookingUid: string;
};
export type AttendanceAskEmail = AttendanceEmailBase & { hostName: string; location: string | null };
export type AttendanceAlertEmail = AttendanceEmailBase & { guestNames: string[] };

export type AttendanceSenders = {
  ask: (email: AttendanceAskEmail) => Promise<void>;
  alert: (email: AttendanceAlertEmail) => Promise<void>;
};

export class AttendanceCheckService {
  constructor(
    private readonly repo: Repo,
    private readonly send: AttendanceSenders,
    private readonly enabled: boolean = process.env.ATTENDANCE_CHECK_ENABLED === "true"
  ) {}

  async runDue(now: Date = new Date()) {
    if (!this.enabled) return { enabled: false, asked: 0, skipped: 0, alerted: 0 };
    const nowIso = now.toISOString();
    let asked = 0;
    let skipped = 0;
    let alerted = 0;

    const toAsk = await this.repo.findNotAsked({
      from: new Date(now.getTime() + ASK_FROM_MS),
      to: new Date(now.getTime() + ASK_TO_MS),
      limit: BATCH,
    });
    for (const booking of toAsk) {
      const recent = booking.createdAt.getTime() > booking.startTime.getTime() - RECENTLY_BOOKED_MS;
      const guests = this.guests(booking);
      const value = recent || guests.length === 0 ? SKIPPED : nowIso;
      if (!(await this.repo.markAsked({ id: booking.id, value }))) continue;
      if (value === SKIPPED) {
        skipped++;
        continue;
      }
      for (const guest of guests) {
        await this.send.ask({
          to: guest.email,
          recipientName: guest.name,
          timeZone: guest.timeZone,
          locale: guest.locale ?? "en",
          eventTitle: booking.title,
          startTime: booking.startTime,
          endTime: booking.endTime,
          bookingUid: booking.uid,
          hostName: booking.user?.name ?? "",
          location: booking.location,
        });
        asked++;
      }
    }

    const unconfirmed = await this.repo.findUnconfirmed({
      from: now,
      to: new Date(now.getTime() + ALERT_BEFORE_MS),
      limit: BATCH,
    });
    for (const booking of unconfirmed) {
      if (!booking.user) continue;
      if (!(await this.repo.markHostNotified({ id: booking.id, value: nowIso }))) continue;
      await this.send.alert({
        to: booking.user.email,
        recipientName: booking.user.name ?? "",
        timeZone: booking.user.timeZone,
        locale: booking.user.locale ?? "en",
        eventTitle: booking.title,
        startTime: booking.startTime,
        endTime: booking.endTime,
        bookingUid: booking.uid,
        guestNames: this.guests(booking).map((guest) => guest.name || guest.email),
      });
      alerted++;
    }

    return { enabled: true, asked, skipped, alerted };
  }

  // The host can be on the attendee list (team bookings, self-tests); they never get asked.
  private guests(booking: Booking) {
    const hostEmail = booking.user?.email.toLowerCase();
    const seen = new Set<string>();
    return booking.attendees.filter((attendee) => {
      const key = attendee.email.toLowerCase();
      if (key === hostEmail || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }
}
