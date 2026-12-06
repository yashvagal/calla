import { PlanRepository } from "@calcom/features/plans/repositories/PlanRepository";
import { checkRateLimitAndThrowError } from "@calcom/lib/checkRateLimitAndThrowError";
import { createCheckoutUrl, getStripe, priceIdFor } from "@lib/billing/stripePlans";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveBillingCaller } from "../_auth";

const bodySchema = z.object({
  tier: z.enum(["PERSONAL", "TEAM"]),
  interval: z.enum(["MONTH", "YEAR"]),
  teamId: z.number().int().positive().optional(),
});

async function postHandler(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Pick a plan" }, { status: 400 });
  const { tier, interval, teamId } = parsed.data;
  if ((tier === "TEAM") !== (teamId !== undefined)) {
    return NextResponse.json({ message: "Team plans are bought for a team" }, { status: 400 });
  }

  const caller = await resolveBillingCaller(teamId);
  if ("error" in caller) return NextResponse.json({ message: caller.error }, { status: caller.status });
  await checkRateLimitAndThrowError({
    rateLimitingType: "core",
    identifier: `billing:checkout:${caller.userId}`,
  });

  const stripe = getStripe();
  if (!stripe || !priceIdFor(tier, interval)) {
    return NextResponse.json({ message: "Payments aren't switched on yet" }, { status: 503 });
  }

  const repo = new PlanRepository();
  const existing = await repo.findByOwner(caller.owner);
  if (existing?.stripeSubscriptionId && existing.status !== "CANCELED") {
    return NextResponse.json(
      { message: "This plan is already paid. Use Manage billing to change it." },
      { status: 409 }
    );
  }
  const seats = "teamId" in caller.owner ? await repo.countAcceptedMembers(caller.owner.teamId) : 1;
  const url = await createCheckoutUrl({
    stripe,
    owner: caller.owner,
    tier,
    interval,
    seats,
    email: caller.email,
    existingCustomerId: existing?.stripeCustomerId ?? null,
  });
  return NextResponse.json({ url });
}

export const POST = defaultResponderForAppDir(postHandler);
