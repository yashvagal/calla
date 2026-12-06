import { createHmac, timingSafeEqual } from "node:crypto";

// The confirm link in a guest's email carries this instead of a sign-in: it only proves the link came
// from us for this booking, so it can confirm attendance and nothing else.
function sign(bookingUid: string, secret: string) {
  return createHmac("sha256", secret).update(`attendance:${bookingUid}`).digest("base64url").slice(0, 32);
}

export function attendanceToken(
  bookingUid: string,
  secret: string | undefined = process.env.NEXTAUTH_SECRET
) {
  if (!secret) throw new Error("attendanceToken: NEXTAUTH_SECRET is not set");
  return sign(bookingUid, secret);
}

export function isValidAttendanceToken(
  bookingUid: string,
  token: string | null | undefined,
  secret: string | undefined = process.env.NEXTAUTH_SECRET
) {
  if (!secret || !token) return false;
  const expected = Buffer.from(sign(bookingUid, secret));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
