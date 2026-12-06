import { getConnectRequestStore } from "@calcom/features/minuet-feed/lib/ConnectRequestStore";
import { checkRateLimitAndThrowError } from "@calcom/lib/checkRateLimitAndThrowError";
import { WEBAPP_URL } from "@calcom/lib/constants";
import getIP from "@calcom/lib/getIP";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

// The pending-code store is capped for everyone at once, so one caller must not be able to fill it.
async function postHandler(request: NextRequest) {
  await checkRateLimitAndThrowError({ identifier: `minuet-connect:${getIP(request)}` });
  const started = getConnectRequestStore().start();
  if (!started) {
    return NextResponse.json(
      { message: "Too many people are connecting right now. Try again in a minute." },
      { status: 429 }
    );
  }
  return NextResponse.json({
    code: started.code,
    pollToken: started.pollToken,
    expiresAt: new Date(started.expiresAt).toISOString(),
    verifyUrl: `${WEBAPP_URL}/minuet/connect?code=${started.code}`,
  });
}

export const POST = defaultResponderForAppDir(postHandler);
