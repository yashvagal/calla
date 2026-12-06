import { ATTENDANCE_SKIPPED } from "@calcom/features/attendance-check/lib/constants";
import { prisma } from "@calcom/prisma";
import type { PrismaClient } from "@calcom/prisma/client";

// Attendance state lives in the booking's metadata (string values, as bookingMetadataSchema requires),
// so the feature needs no schema change:
//   attendanceAskedAt        ISO time the guest was asked, or ATTENDANCE_SKIPPED
//   attendanceConfirmedAt    ISO time the guest tapped "Yes, I'm coming"
//   attendanceHostNotifiedAt ISO time the host was told the guest hasn't confirmed
const bookingSelect = {
  id: true,
  uid: true,
  title: true,
  startTime: true,
  endTime: true,
  createdAt: true,
  location: true,
  user: { select: { name: true, email: true, timeZone: true, locale: true } },
  attendees: { select: { name: true, email: true, timeZone: true, locale: true } },
} as const;

export class AttendanceCheckRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async findNotAsked({ from, to, limit }: { from: Date; to: Date; limit: number }) {
    const rows = await this.prismaClient.$queryRaw<{ id: number }[]>`
      SELECT id FROM "Booking"
      WHERE status = 'accepted' AND "startTime" >= ${from} AND "startTime" <= ${to}
        AND NOT (coalesce(metadata, '{}'::jsonb) ? 'attendanceAskedAt')
      ORDER BY "startTime" LIMIT ${limit}`;
    return this.findByIds(rows.map((row) => row.id));
  }

  async findUnconfirmed({ from, to, limit }: { from: Date; to: Date; limit: number }) {
    const rows = await this.prismaClient.$queryRaw<{ id: number }[]>`
      SELECT id FROM "Booking"
      WHERE status = 'accepted' AND "startTime" >= ${from} AND "startTime" <= ${to}
        AND metadata ? 'attendanceAskedAt' AND metadata->>'attendanceAskedAt' <> ${ATTENDANCE_SKIPPED}::text
        AND NOT (metadata ? 'attendanceConfirmedAt') AND NOT (metadata ? 'attendanceHostNotifiedAt')
      ORDER BY "startTime" LIMIT ${limit}`;
    return this.findByIds(rows.map((row) => row.id));
  }

  // Each mark only writes when the key is missing, so it doubles as a claim: two overlapping cron runs
  // can't both email, and a second tap on the confirm button keeps the first time.
  async markAsked({ id, value }: { id: number; value: string }) {
    return this.setIfMissing(id, "attendanceAskedAt", value);
  }

  async markHostNotified({ id, value }: { id: number; value: string }) {
    return this.setIfMissing(id, "attendanceHostNotifiedAt", value);
  }

  async markConfirmed({ uid, value }: { uid: string; value: string }) {
    await this.prismaClient.$executeRaw`
      UPDATE "Booking"
      SET metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object('attendanceConfirmedAt', ${value}::text)
      WHERE uid = ${uid} AND status = 'accepted' AND NOT (coalesce(metadata, '{}'::jsonb) ? 'attendanceConfirmedAt')`;
  }

  async findByUidForGuest({ uid }: { uid: string }) {
    return this.prismaClient.booking.findUnique({
      where: { uid },
      select: {
        uid: true,
        title: true,
        status: true,
        startTime: true,
        endTime: true,
        metadata: true,
        user: { select: { name: true, timeZone: true } },
        attendees: { select: { timeZone: true }, take: 1 },
      },
    });
  }

  private async setIfMissing(id: number, key: string, value: string) {
    const count = await this.prismaClient.$executeRaw`
      UPDATE "Booking"
      SET metadata = coalesce(metadata, '{}'::jsonb) || jsonb_build_object(${key}::text, ${value}::text)
      WHERE id = ${id} AND NOT (coalesce(metadata, '{}'::jsonb) ? ${key}::text)`;
    return count === 1;
  }

  private async findByIds(ids: number[]) {
    if (ids.length === 0) return [];
    return this.prismaClient.booking.findMany({
      where: { id: { in: ids } },
      select: bookingSelect,
      orderBy: { startTime: "asc" },
    });
  }
}
