import { isValidAttendanceToken } from "@calcom/features/attendance-check/lib/attendanceToken";
import type { AttendanceCheckRepository } from "@calcom/features/attendance-check/repositories/AttendanceCheckRepository";

type Repo = Pick<AttendanceCheckRepository, "findByUidForGuest" | "markConfirmed">;

export type AttendanceGuestView =
  | { state: "invalid" }
  | { state: "cancelled" | "past"; title: string }
  | {
      state: "ask" | "confirmed";
      title: string;
      hostName: string;
      startTime: Date;
      endTime: Date;
      timeZone: string;
    };

// What a guest sees after tapping the link in the "still coming?" email. The page only shows a
// button; confirming is a separate POST, so link scanners that open every URL can't confirm for them.
export class AttendanceGuestService {
  constructor(
    private readonly repo: Repo,
    private readonly secret: string | undefined = process.env.NEXTAUTH_SECRET
  ) {}

  async view(
    uid: string,
    token: string | null | undefined,
    now: Date = new Date()
  ): Promise<AttendanceGuestView> {
    if (!isValidAttendanceToken(uid, token, this.secret)) return { state: "invalid" };
    const booking = await this.repo.findByUidForGuest({ uid });
    if (!booking) return { state: "invalid" };
    if (booking.status !== "ACCEPTED") return { state: "cancelled", title: booking.title };
    if (booking.endTime.getTime() < now.getTime()) return { state: "past", title: booking.title };
    const metadata = (booking.metadata ?? {}) as Record<string, unknown>;
    return {
      state: typeof metadata.attendanceConfirmedAt === "string" ? "confirmed" : "ask",
      title: booking.title,
      hostName: booking.user?.name ?? "",
      startTime: booking.startTime,
      endTime: booking.endTime,
      timeZone: booking.attendees[0]?.timeZone || booking.user?.timeZone || "UTC",
    };
  }

  async confirm(uid: string, token: string | null | undefined, now: Date = new Date()) {
    const view = await this.view(uid, token, now);
    if (view.state !== "ask") return view;
    await this.repo.markConfirmed({ uid, value: now.toISOString() });
    return { ...view, state: "confirmed" as const };
  }
}
