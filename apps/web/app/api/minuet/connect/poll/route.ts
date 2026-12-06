import { getConnectRequestStore } from "@calcom/features/minuet-feed/lib/ConnectRequestStore";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

async function getHandler(request: NextRequest) {
  const token = request.nextUrl.searchParams.get("token") ?? "";
  if (!/^[a-f0-9]{48}$/.test(token)) return NextResponse.json({ status: "expired" });
  return NextResponse.json(getConnectRequestStore().poll(token), {
    headers: { "Cache-Control": "no-store" },
  });
}

export const GET = defaultResponderForAppDir(getHandler);
