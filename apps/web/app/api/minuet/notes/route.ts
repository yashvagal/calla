import { getMinuetFeedRepository } from "@calcom/features/minuet-feed/lib/getMinuetFeedService";
import { checkRateLimitAndThrowError } from "@calcom/lib/checkRateLimitAndThrowError";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
  bookingUid: z.string().min(1).max(100),
  summary: z.string().trim().min(1).max(4000),
  notesUrl: z
    .string()
    .url()
    .max(500)
    .refine((url) => url.startsWith("https://"), "Use an https link")
    .nullish(),
});

// Minuet sends its notes for a Calla meeting back here, so the host sees them on the booking in Calla.
// Same key as the calendar feed; only bookings the key's owner hosts can be written.
async function postHandler(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  const apiKey = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!apiKey) return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  const repository = getMinuetFeedRepository();
  const user = await repository.findUserByApiKey(apiKey);
  if (!user) return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  await checkRateLimitAndThrowError({ rateLimitingType: "core", identifier: `minuet-notes:${user.id}` });

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: parsed.error.issues[0]?.message ?? "Bad request" }, { status: 400 });
  }
  const saved = await repository.saveMinuetNotes({
    userId: user.id,
    bookingUid: parsed.data.bookingUid,
    summary: parsed.data.summary,
    notesUrl: parsed.data.notesUrl ?? null,
    at: new Date().toISOString(),
  });
  if (!saved) return NextResponse.json({ message: "Booking not found" }, { status: 404 });
  return NextResponse.json({ ok: true });
}

export const POST = defaultResponderForAppDir(postHandler);
