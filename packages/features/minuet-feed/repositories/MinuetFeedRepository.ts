import { generateUniqueAPIKey, hashAPIKey } from "@calcom/features/api-keys-legacy/api-keys/lib/apiKeys";
import { BUSY_BLOCK_REFERENCE_TYPE } from "@calcom/features/busy-blocks/repositories/BusyBlockRepository";
import { CredentialRepository } from "@calcom/features/credentials/repositories/CredentialRepository";
import { prisma } from "@calcom/prisma";
import type { Prisma, PrismaClient } from "@calcom/prisma/client";
import { v4 as uuidv4 } from "uuid";

export const MINUET_KEY_NOTE = "Minuet calendar";

function apiKeyPrefix() {
  return process.env.API_KEY_PREFIX ?? "cal_";
}

export class MinuetFeedRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async createApiKey({ userId, note }: { userId: number; note: string }): Promise<string> {
    const [hashedKey, rawKey] = generateUniqueAPIKey();
    await this.prismaClient.apiKey.create({ data: { id: uuidv4(), userId, hashedKey, note } });
    return `${apiKeyPrefix()}${rawKey}`;
  }

  async findUserByApiKey(apiKey: string) {
    const prefix = apiKeyPrefix();
    const raw = apiKey.startsWith(prefix) ? apiKey.slice(prefix.length) : apiKey;
    const key = await this.prismaClient.apiKey.findUnique({
      where: { hashedKey: hashAPIKey(raw) },
      select: {
        id: true,
        expiresAt: true,
        user: { select: { id: true, email: true, name: true, timeZone: true, locked: true } },
      },
    });
    if (!key?.user || key.user.locked) return null;
    if (key.expiresAt && key.expiresAt.getTime() < Date.now()) return null;
    await this.prismaClient.apiKey.update({ where: { id: key.id }, data: { lastUsedAt: new Date() } });
    return key.user;
  }

  async findUserLabel({ userId }: { userId: number }) {
    const user = await this.prismaClient.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true },
    });
    return user ? user.name || user.email : "";
  }

  // Every Google calendar the person checks for conflicts (user level), across all connected accounts.
  async findGoogleCalendars({ userId }: { userId: number }) {
    return this.prismaClient.selectedCalendar.findMany({
      where: {
        userId,
        eventTypeId: null,
        integration: "google_calendar",
        credentialId: { not: null },
        credential: { invalid: { not: true } },
      },
      select: { externalId: true, credentialId: true },
    });
  }

  async findCredentialForCalendarService({ id }: { id: number }) {
    return CredentialRepository.findCredentialForCalendarServiceById({ id });
  }

  // Calla bookings behind Google events, so Minuet can show the guest and their answers.
  async findBookingsByCalendarEventIds({ userId, eventIds }: { userId: number; eventIds: string[] }) {
    if (eventIds.length === 0) return [];
    const rows = await this.prismaClient.bookingReference.findMany({
      where: {
        type: "google_calendar",
        uid: { in: eventIds },
        deleted: null,
        booking: { userId, status: "ACCEPTED" },
      },
      select: {
        uid: true,
        booking: {
          select: {
            uid: true,
            title: true,
            responses: true,
            attendees: { select: { name: true, email: true } },
            eventType: { select: { title: true, bookingFields: true } },
          },
        },
      },
    });
    return rows.flatMap((row) => (row.booking ? [{ eventId: row.uid, ...row.booking }] : []));
  }

  // Minuet's notes for a booking the person hosts. Values are strings, as bookingMetadataSchema requires.
  async saveMinuetNotes({
    userId,
    bookingUid,
    summary,
    notesUrl,
    at,
  }: {
    userId: number;
    bookingUid: string;
    summary: string;
    notesUrl: string | null;
    at: string;
  }) {
    const booking = await this.prismaClient.booking.findFirst({
      where: { uid: bookingUid, userId },
      select: { id: true, metadata: true },
    });
    if (!booking) return false;
    const current =
      booking.metadata && typeof booking.metadata === "object" && !Array.isArray(booking.metadata)
        ? (booking.metadata as Record<string, unknown>)
        : {};
    const next: Record<string, unknown> = { ...current, minuetSummary: summary, minuetNotesAt: at };
    if (notesUrl) next.minuetNotesUrl = notesUrl;
    else delete next.minuetNotesUrl;
    await this.prismaClient.booking.update({
      where: { id: booking.id },
      data: { metadata: next as Prisma.InputJsonObject },
    });
    return true;
  }

  // Calla's own private "Busy" copies, so they never show up as meetings.
  async findBusyBlockEventIds({ credentialIds }: { credentialIds: number[] }) {
    if (credentialIds.length === 0) return [];
    const rows = await this.prismaClient.bookingReference.findMany({
      where: { type: BUSY_BLOCK_REFERENCE_TYPE, credentialId: { in: credentialIds }, deleted: null },
      select: { uid: true },
    });
    return rows.map((row) => row.uid);
  }
}
