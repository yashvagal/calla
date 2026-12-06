import { getRoutingFormService } from "@calcom/features/routing-forms/lib/getRoutingFormService";
import { checkRateLimitAndThrowError } from "@calcom/lib/checkRateLimitAndThrowError";
import getIP from "@calcom/lib/getIP";
import { piiHasher } from "@calcom/lib/server/PiiHasher";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";

const bodySchema = z.object({
  target: z.union([
    z.object({ username: z.string().min(1).max(100) }),
    z.object({ teamSlug: z.string().min(1).max(100) }),
  ]),
  slug: z.string().min(1).max(60),
  answers: z.record(z.string(), z.string()),
});

// Public: a visitor submits a routing form and gets back the booking page to open.
async function postHandler(request: NextRequest) {
  await checkRateLimitAndThrowError({
    rateLimitingType: "core",
    identifier: `routing-forms:route:${piiHasher.hash(getIP(request))}`,
  });
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const { target, slug, answers } = parsed.data;
  const result = await getRoutingFormService().route(target, slug, answers);
  return NextResponse.json({ redirectTo: result.redirectTo });
}

export const POST = defaultResponderForAppDir(postHandler);
