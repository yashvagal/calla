import { CredentialRepository } from "@calcom/features/credentials/repositories/CredentialRepository";
import { prisma } from "@calcom/prisma";
import type { PrismaClient } from "@calcom/prisma/client";
import { BookingStatus } from "@calcom/prisma/enums";

// Busy blocks are stored as booking references of their own type. It has no "_calendar" suffix, so the
// regular booking flows (EventManager reschedule and cancel) never treat them as the real calendar event.
export const BUSY_BLOCK_REFERENCE_TYPE = "busy_block";

const ownerSelect = { id: true, email: true, name: true, timeZone: true, locale: true } as const;

const referenceSelect = {
  id: true,
  type: true,
  uid: true,
  credentialId: true,
  externalCalendarId: true,
  meetingId: true,
} as const;

export class BusyBlockRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async findOptedInUsers() {
    return this.prismaClient.user.findMany({
      where: { metadata: { path: ["busyBlocks"], equals: true }, locked: false },
      select: ownerSelect,
    });
  }

  // Users who still have busy blocks on upcoming bookings (for example after turning the setting off).
  async findUsersWithUpcomingBlocks({ from }: { from: Date }) {
    return this.prismaClient.user.findMany({
      where: {
        credentials: {
          some: {
            references: { some: { type: BUSY_BLOCK_REFERENCE_TYPE, booking: { endTime: { gt: from } } } },
          },
        },
      },
      select: ownerSelect,
    });
  }

  async findCredentialIds({ userId }: { userId: number }) {
    const credentials = await this.prismaClient.credential.findMany({
      where: { userId },
      select: { id: true },
    });
    return credentials.map((credential) => credential.id);
  }

  // The calendars the user checks for conflicts, at user level (not per event type).
  async findConflictCalendars({ userId }: { userId: number }) {
    return this.prismaClient.selectedCalendar.findMany({
      where: {
        userId,
        eventTypeId: null,
        credentialId: { not: null },
        credential: { invalid: { not: true } },
      },
      select: { integration: true, externalId: true, credentialId: true },
    });
  }

  async findCredentialForCalendarService({ id }: { id: number }) {
    return CredentialRepository.findCredentialForCalendarServiceById({ id });
  }

  // Upcoming bookings the user organizes or is on as a host or guest (collective team events, other people's
  // invites), plus any upcoming booking still carrying the user's busy blocks (cancelled ones, whose blocks go).
  async findBookingsToSync({
    userId,
    email,
    credentialIds,
    from,
    until,
  }: {
    userId: number;
    email: string;
    credentialIds: number[];
    from: Date;
    until: Date;
  }) {
    return this.prismaClient.booking.findMany({
      where: {
        endTime: { gt: from },
        OR: [
          {
            status: BookingStatus.ACCEPTED,
            startTime: { lt: until },
            OR: [{ userId }, { attendees: { some: { email: { equals: email, mode: "insensitive" } } } }],
          },
          {
            references: {
              some: { type: BUSY_BLOCK_REFERENCE_TYPE, credentialId: { in: credentialIds } },
            },
          },
        ],
      },
      select: {
        id: true,
        uid: true,
        status: true,
        startTime: true,
        endTime: true,
        references: { where: { deleted: null }, select: referenceSelect },
      },
      orderBy: { startTime: "asc" },
      take: 500,
    });
  }

  async createReference(data: {
    bookingId: number;
    credentialId: number;
    externalCalendarId: string;
    uid: string;
    meetingId: string;
  }) {
    await this.prismaClient.bookingReference.create({
      data: { ...data, type: BUSY_BLOCK_REFERENCE_TYPE },
    });
  }

  async updateReference({ id, uid, meetingId }: { id: number; uid: string; meetingId: string }) {
    await this.prismaClient.bookingReference.update({ where: { id }, data: { uid, meetingId } });
  }

  async deleteReference({ id }: { id: number }) {
    await this.prismaClient.bookingReference.deleteMany({ where: { id, type: BUSY_BLOCK_REFERENCE_TYPE } });
  }
}
