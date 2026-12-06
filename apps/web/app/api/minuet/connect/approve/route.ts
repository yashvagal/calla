import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { getConnectRequestStore } from "@calcom/features/minuet-feed/lib/ConnectRequestStore";
import { getMinuetFeedRepository } from "@calcom/features/minuet-feed/lib/getMinuetFeedService";
import { MINUET_KEY_NOTE } from "@calcom/features/minuet-feed/repositories/MinuetFeedRepository";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import { cookies, headers } from "next/headers";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({ code: z.string().min(4).max(16) });

async function postHandler(request: NextRequest) {
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  const userId = session?.user?.id;
  if (!userId) return NextResponse.json({ message: "Not signed in" }, { status: 401 });

  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });

  const store = getConnectRequestStore();
  if (!store.isWaiting(parsed.data.code)) {
    return NextResponse.json(
      { message: "This code has expired. Press Connect in Minuet again." },
      { status: 410 }
    );
  }
  const repository = getMinuetFeedRepository();
  const apiKey = await repository.createApiKey({ userId, note: MINUET_KEY_NOTE });
  const label = await repository.findUserLabel({ userId });
  if (!store.approve(parsed.data.code, apiKey, label)) {
    return NextResponse.json(
      { message: "This code has expired. Press Connect in Minuet again." },
      { status: 410 }
    );
  }
  return NextResponse.json({ ok: true });
}

export const POST = defaultResponderForAppDir(postHandler);
