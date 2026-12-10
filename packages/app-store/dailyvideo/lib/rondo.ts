import { createHash } from "node:crypto";
import process from "node:process";
import { prisma } from "@calcom/prisma";
import { MembershipRole } from "@calcom/prisma/enums";
import type { CalendarEvent } from "@calcom/types/Calendar";
import type { PartialReference } from "@calcom/types/EventManager";
import type { VideoApiAdapter, VideoCallData } from "@calcom/types/VideoApiAdapter";

// Calla Video rooms run on Rondo (rondo.studiko.app), our own video app, when RONDO_URL is set.
// Rondo derives the same room code from the booking uid, so Calla needs no secret and no API call,
// and a distinct type keeps the Daily-only paths (the /video/<uid> page, recordings) out of it.
export const RONDO_VIDEO_TYPE = "rondo_video";

const BASE32 = "abcdefghijklmnopqrstuvwxyz234567";

export function getRondoUrl(): string | null {
  const url = process.env.RONDO_URL?.trim();
  return url ? url.replace(/\/+$/, "") : null;
}

// "c-" + the first 12 base32 characters of SHA-256("rondo-calla:" + uid). Must match Rondo's own
// derivation (test vector: "test-uid-123" -> "c-zqd3kibzzff3").
export function callaRoomCode(uid: string): string {
  const digest = createHash("sha256").update(`rondo-calla:${uid}`).digest();
  let code = "";
  let buffer = 0;
  let bits = 0;
  for (let i = 0; i < digest.length; i++) {
    buffer = (buffer << 8) | digest[i];
    bits += 8;
    while (bits >= 5 && code.length < 12) {
      code += BASE32[(buffer >> (bits - 5)) & 31];
      bits -= 5;
    }
    buffer &= (1 << bits) - 1;
    if (code.length === 12) break;
  }
  return `c-${code}`;
}

// Rondo is internal: only these organizers can host a room, so only they may pick Calla Video.
// Same format as Rondo's HOST_EMAILS: exact addresses plus "@domain" entries.
export function isRondoHostEmail(
  email: string | null | undefined,
  list: string | undefined = process.env.RONDO_HOST_EMAILS
): boolean {
  if (!email || !list) return false;
  const address = email.trim().toLowerCase();
  return list
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean)
    .some((entry) => (entry.startsWith("@") ? address.endsWith(entry) : address === entry));
}

// The location picker hides Calla Video from everyone else, but Calla also falls back to it on its own
// (no location, Meet without a Google calendar, dynamic group links). So the room is only handed out
// when the organizer is a Rondo host, or the booking is for a team with a Rondo host as owner or admin.
export async function canHostRondoRoom(event: Pick<CalendarEvent, "organizer" | "team">): Promise<boolean> {
  if (isRondoHostEmail(event.organizer?.email)) return true;
  const teamId = event.team?.id;
  if (!teamId) return false;
  const admins = await prisma.membership.findMany({
    where: { teamId, accepted: true, role: { in: [MembershipRole.OWNER, MembershipRole.ADMIN] } },
    select: { user: { select: { email: true } } },
  });
  return admins.some((membership) => isRondoHostEmail(membership.user.email));
}

async function rondoRoomForHost(
  event: CalendarEvent,
  baseUrl: string,
  canHost: (event: CalendarEvent) => Promise<boolean>
): Promise<VideoCallData> {
  if (!(await canHost(event))) {
    throw new Error("Calla Video rooms on Rondo are only for Rondo hosts");
  }
  return rondoRoomFor(event.uid, baseUrl);
}

export function rondoRoomFor(uid: string | null | undefined, baseUrl: string): VideoCallData {
  if (!uid) throw new Error("A Rondo room needs the booking uid");
  const code = callaRoomCode(uid);
  return { type: RONDO_VIDEO_TYPE, id: code, password: "", url: `${baseUrl}/r/${code}` };
}

export const RondoVideoApiAdapter = (
  baseUrl: string,
  canHost: (event: CalendarEvent) => Promise<boolean> = canHostRondoRoom
): VideoApiAdapter => ({
  getAvailability: () => Promise.resolve([]),
  createMeeting: async (event: CalendarEvent) => rondoRoomForHost(event, baseUrl, canHost),
  updateMeeting: async (_bookingRef: PartialReference, event: CalendarEvent) =>
    rondoRoomForHost(event, baseUrl, canHost),
  // Rondo rooms exist only while someone is in them, so there is nothing to delete.
  deleteMeeting: () => Promise.resolve(),
});
