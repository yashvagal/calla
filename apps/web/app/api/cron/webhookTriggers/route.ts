import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import { isCronAuthorized } from "@calcom/lib/isCronAuthorized";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { handleWebhookScheduledTriggers } from "@calcom/features/webhooks/lib/handleWebhookScheduledTriggers";
import prisma from "@calcom/prisma";

async function postHandler(req: NextRequest) {
  if (!isCronAuthorized(req)) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }

  await handleWebhookScheduledTriggers(prisma);

  return NextResponse.json({ ok: true });
}

export const POST = defaultResponderForAppDir(postHandler);
