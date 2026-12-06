import { PlanRepository } from "@calcom/features/plans/repositories/PlanRepository";
import { createPortalUrl, getStripe } from "@lib/billing/stripePlans";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { z } from "zod";
import { resolveBillingCaller } from "../_auth";

const bodySchema = z.object({ teamId: z.number().int().positive().optional() });

async function postHandler(request: NextRequest) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ message: "Bad request" }, { status: 400 });
  const caller = await resolveBillingCaller(parsed.data.teamId);
  if ("error" in caller) return NextResponse.json({ message: caller.error }, { status: caller.status });

  const stripe = getStripe();
  const plan = await new PlanRepository().findByOwner(caller.owner);
  if (!stripe || !plan?.stripeCustomerId) {
    return NextResponse.json({ message: "There is no paid plan to manage yet" }, { status: 404 });
  }
  return NextResponse.json({ url: await createPortalUrl(stripe, plan.stripeCustomerId) });
}

export const POST = defaultResponderForAppDir(postHandler);
