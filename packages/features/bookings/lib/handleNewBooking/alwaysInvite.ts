import process from "node:process";

const EMAIL = /^[^\s@<>,;:"]+@[^\s@<>,;:"]+\.[^\s@<>,;:"]+$/;

/**
 * Guests a team adds to every booking of its event types, so the invite also reaches another calendar the
 * team uses (Yash, Dec 18: Nightingale bookings also invite his Curanostics address). Set on the server as
 * CALLA_TEAM_ALWAYS_INVITE="<team slug>=<email>+<email>;<team slug>=<email>".
 */
export function parseAlwaysInvite(raw: string | undefined): Map<string, string[]> {
  const byTeam = new Map<string, string[]>();
  for (const entry of (raw ?? "").split(";")) {
    const [slug, emails] = entry.split("=");
    const key = slug?.trim().toLowerCase();
    if (!key || !emails) continue;
    const valid = emails
      .split("+")
      .map((email) => email.trim().toLowerCase())
      .filter((email) => EMAIL.test(email));
    if (valid.length) byTeam.set(key, Array.from(new Set([...(byTeam.get(key) ?? []), ...valid])));
  }
  return byTeam;
}

/** The team's always-invited guests that aren't already on the booking (booker, guests or hosts). */
export function alwaysInviteEmails(
  teamSlug: string | null | undefined,
  alreadyOnBooking: string[],
  raw: string | undefined = process.env.CALLA_TEAM_ALWAYS_INVITE
): string[] {
  if (!teamSlug) return [];
  const taken = new Set(alreadyOnBooking.map((email) => email.trim().toLowerCase()));
  return (parseAlwaysInvite(raw).get(teamSlug.toLowerCase()) ?? []).filter((email) => !taken.has(email));
}
