import {
  getMinuetFeedRepository,
  getMinuetFeedService,
} from "@calcom/features/minuet-feed/lib/getMinuetFeedService";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

// Minuet reads the person's upcoming meetings with the key it got from /minuet/connect.
async function getHandler(request: NextRequest) {
  const header = request.headers.get("authorization") ?? "";
  const apiKey = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!apiKey) return NextResponse.json({ message: "Not authenticated" }, { status: 401 });

  const user = await getMinuetFeedRepository().findUserByApiKey(apiKey);
  if (!user) return NextResponse.json({ message: "Not authenticated" }, { status: 401 });

  const params = request.nextUrl.searchParams;
  const { events, failedCalendars } = await getMinuetFeedService().listEvents({
    userId: user.id,
    pastDays: Number(params.get("pastDays") ?? 1),
    nextDays: Number(params.get("nextDays") ?? 14),
  });
  return NextResponse.json(
    { account: { name: user.name, email: user.email, timeZone: user.timeZone }, events, failedCalendars },
    { headers: { "Cache-Control": "no-store" } }
  );
}

export const GET = defaultResponderForAppDir(getHandler);
