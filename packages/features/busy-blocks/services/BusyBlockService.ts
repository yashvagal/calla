import type { BusyBlockRepository } from "@calcom/features/busy-blocks/repositories/BusyBlockRepository";
import { BUSY_BLOCK_REFERENCE_TYPE } from "@calcom/features/busy-blocks/repositories/BusyBlockRepository";
import logger from "@calcom/lib/logger";
import { BookingStatus } from "@calcom/prisma/enums";

const log = logger.getSubLogger({ prefix: ["BusyBlockService"] });

// Blocks are only kept for bookings in this window; later bookings get theirs as they come closer.
export const HORIZON_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

type Repo = Pick<
  BusyBlockRepository,
  | "findOptedInUsers"
  | "findUsersWithUpcomingBlocks"
  | "findConflictCalendars"
  | "findCredentialIds"
  | "findBookingsToSync"
  | "createReference"
  | "updateReference"
  | "deleteReference"
>;

export type BlockOwner = { id: number; name: string | null; timeZone: string; locale: string | null };
type SyncedUser = BlockOwner & { email: string };

export type BlockTarget = { credentialId: number; externalCalendarId: string };

export type BlockTime = { start: Date; end: Date; bookingUid: string };

export interface BusyBlockWriter {
  create(args: { owner: BlockOwner; target: BlockTarget; time: BlockTime }): Promise<string>;
  update(args: { owner: BlockOwner; target: BlockTarget; time: BlockTime; uid: string }): Promise<string>;
  remove(args: { target: BlockTarget; uid: string }): Promise<void>;
}

export type BusyBlockRunResult = {
  users: number;
  created: number;
  updated: number;
  removed: number;
  failed: number;
};

type Booking = Awaited<ReturnType<Repo["findBookingsToSync"]>>[number];
type Reference = Booking["references"][number];

// meetingId on a block records which booking and which times it was written for. A rescheduled
// booking can come with copies of the old booking's references; those copies are not ours to manage.
function stamp(booking: Pick<Booking, "id" | "startTime" | "endTime">) {
  return `${booking.id}:${booking.startTime.getTime()}:${booking.endTime.getTime()}`;
}

function targetKey(target: { credentialId: number | null; externalCalendarId: string | null }) {
  return `${target.credentialId}|${target.externalCalendarId}`;
}

export class BusyBlockService {
  constructor(
    private readonly repo: Repo,
    private readonly writer: BusyBlockWriter
  ) {}

  async runDue(now: Date = new Date()): Promise<BusyBlockRunResult> {
    const result: BusyBlockRunResult = { users: 0, created: 0, updated: 0, removed: 0, failed: 0 };
    const optedIn = await this.repo.findOptedInUsers();
    const optedInIds = new Set(optedIn.map((user) => user.id));
    const leftovers = (await this.repo.findUsersWithUpcomingBlocks({ from: now })).filter(
      (user) => !optedInIds.has(user.id)
    );

    for (const user of optedIn) await this.syncUser(user, true, now, result);
    for (const user of leftovers) await this.syncUser(user, false, now, result);
    return result;
  }

  private async syncUser(owner: SyncedUser, enabled: boolean, now: Date, result: BusyBlockRunResult) {
    result.users++;
    const until = new Date(now.getTime() + HORIZON_DAYS * DAY_MS);
    const targets = enabled ? await this.loadTargets(owner.id) : [];
    const credentialIds = await this.repo.findCredentialIds({ userId: owner.id });
    const bookings = await this.repo.findBookingsToSync({
      userId: owner.id,
      email: owner.email,
      credentialIds,
      from: now,
      until,
    });

    for (const booking of bookings) {
      const wanted = this.wantedTargets(booking, targets, until);
      await this.syncBooking(owner, booking, wanted, new Set(credentialIds), result);
    }
  }

  private async loadTargets(userId: number): Promise<BlockTarget[]> {
    const calendars = await this.repo.findConflictCalendars({ userId });
    const unique = new Map<string, BlockTarget>();
    for (const calendar of calendars) {
      if (calendar.credentialId === null) continue;
      const target = { credentialId: calendar.credentialId, externalCalendarId: calendar.externalId };
      unique.set(targetKey(target), target);
    }
    return Array.from(unique.values());
  }

  // Every conflict calendar except those in the account that already holds the real event.
  private wantedTargets(booking: Booking, targets: BlockTarget[], until: Date) {
    if (booking.status !== BookingStatus.ACCEPTED || booking.startTime >= until) return [];
    const realEventAccounts = new Set(
      booking.references
        .filter((reference) => reference.type.endsWith("_calendar") && reference.credentialId !== null)
        .map((reference) => reference.credentialId)
    );
    return targets.filter((target) => !realEventAccounts.has(target.credentialId));
  }

  private async syncBooking(
    owner: BlockOwner,
    booking: Booking,
    wanted: BlockTarget[],
    ownCredentials: Set<number>,
    result: BusyBlockRunResult
  ) {
    const expected = stamp(booking);
    const time: BlockTime = { start: booking.startTime, end: booking.endTime, bookingUid: booking.uid };
    const wantedByKey = new Map(wanted.map((target) => [targetKey(target), target]));
    // Several people's blocks can sit on one booking (a team event); each person manages only their own.
    const blocks = booking.references.filter(
      (reference) =>
        reference.type === BUSY_BLOCK_REFERENCE_TYPE &&
        (reference.credentialId === null || ownCredentials.has(reference.credentialId))
    );
    const kept = new Set<string>();

    for (const block of blocks) {
      if (!block.meetingId?.startsWith(`${booking.id}:`)) {
        await this.attempt(result, () => this.repo.deleteReference({ id: block.id }));
        continue;
      }
      const key = targetKey(block);
      const target = wantedByKey.get(key);
      if (!target || kept.has(key)) {
        await this.removeBlock(block, result);
        continue;
      }
      kept.add(key);
      if (block.meetingId !== expected) {
        const ok = await this.attempt(result, async () => {
          const uid = await this.writer.update({ owner, target, time, uid: block.uid });
          await this.repo.updateReference({ id: block.id, uid, meetingId: expected });
        });
        if (ok) result.updated++;
      }
    }

    for (const [key, target] of Array.from(wantedByKey.entries())) {
      if (kept.has(key)) continue;
      const ok = await this.attempt(result, async () => {
        const uid = await this.writer.create({ owner, target, time });
        await this.repo.createReference({
          bookingId: booking.id,
          credentialId: target.credentialId,
          externalCalendarId: target.externalCalendarId,
          uid,
          meetingId: expected,
        });
      });
      if (ok) result.created++;
    }
  }

  private async removeBlock(block: Reference, result: BusyBlockRunResult) {
    const ok = await this.attempt(result, async () => {
      if (block.credentialId !== null && block.externalCalendarId) {
        await this.writer.remove({
          target: { credentialId: block.credentialId, externalCalendarId: block.externalCalendarId },
          uid: block.uid,
        });
      }
      await this.repo.deleteReference({ id: block.id });
    });
    if (ok) result.removed++;
  }

  // One failed calendar call must not stop the rest; the next run retries it.
  private async attempt(result: BusyBlockRunResult, work: () => Promise<void>) {
    try {
      await work();
      return true;
    } catch (error) {
      result.failed++;
      log.warn("Busy block step failed; it will be retried on the next run", { error: String(error) });
      return false;
    }
  }
}
