import { prisma } from "@calcom/prisma";
import type { PrismaClient } from "@calcom/prisma/client";
import type { EventReminderRecipient, EventReminderTiming } from "@calcom/prisma/enums";

const reminderSelect = {
  id: true,
  eventTypeId: true,
  timing: true,
  offsetMinutes: true,
  recipient: true,
  subject: true,
  message: true,
  enabled: true,
} as const;

export type ReminderInput = {
  timing: EventReminderTiming;
  offsetMinutes: number;
  recipient: EventReminderRecipient;
  subject?: string | null;
  message?: string | null;
  enabled?: boolean;
};

export class EventTypeReminderRepository {
  constructor(private readonly prismaClient: PrismaClient = prisma) {}

  async findByEventTypeId({ eventTypeId }: { eventTypeId: number }) {
    return this.prismaClient.eventTypeReminder.findMany({
      where: { eventTypeId },
      select: reminderSelect,
      orderBy: [{ timing: "asc" }, { offsetMinutes: "desc" }],
    });
  }

  async findById({ id }: { id: number }) {
    return this.prismaClient.eventTypeReminder.findUnique({ where: { id }, select: reminderSelect });
  }

  async findAllEnabled() {
    return this.prismaClient.eventTypeReminder.findMany({
      where: { enabled: true },
      select: {
        ...reminderSelect,
        eventType: { select: { title: true, slug: true, team: { select: { name: true } } } },
      },
    });
  }

  async create({ eventTypeId, data }: { eventTypeId: number; data: ReminderInput }) {
    return this.prismaClient.eventTypeReminder.create({
      data: { eventTypeId, ...data },
      select: reminderSelect,
    });
  }

  async update({ id, data }: { id: number; data: Partial<ReminderInput> }) {
    return this.prismaClient.eventTypeReminder.update({ where: { id }, data, select: reminderSelect });
  }

  async delete({ id }: { id: number }) {
    await this.prismaClient.eventTypeReminder.delete({ where: { id } });
  }

  // Bookings whose reminder moment falls in [windowStart, windowEnd] and that haven't had this
  // reminder yet. The window is anchored on start for "before" and on end for "after".
  async findDueBookings({
    reminderId,
    eventTypeId,
    anchor,
    windowStart,
    windowEnd,
    limit,
  }: {
    reminderId: number;
    eventTypeId: number;
    anchor: "startTime" | "endTime";
    windowStart: Date;
    windowEnd: Date;
    limit: number;
  }) {
    return this.prismaClient.booking.findMany({
      where: {
        eventTypeId,
        status: "ACCEPTED",
        [anchor]: { gte: windowStart, lte: windowEnd },
        remindersSent: { none: { reminderId } },
      },
      select: {
        id: true,
        uid: true,
        title: true,
        startTime: true,
        endTime: true,
        createdAt: true,
        location: true,
        user: { select: { name: true, email: true, timeZone: true, locale: true } },
        attendees: { select: { name: true, email: true, timeZone: true, locale: true } },
      },
      orderBy: { [anchor]: "asc" },
      take: limit,
    });
  }

  // Inserting first claims the send, so two overlapping cron runs can't both email.
  async claimSend({ reminderId, bookingId }: { reminderId: number; bookingId: number }) {
    const result = await this.prismaClient.eventReminderSent.createMany({
      data: [{ reminderId, bookingId }],
      skipDuplicates: true,
    });
    return result.count === 1;
  }
}
