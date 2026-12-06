import { PlanRepository } from "@calcom/features/plans/repositories/PlanRepository";
import { isBillingEnabled } from "@calcom/features/plans/services/PlanService";
import { isCronAuthorized } from "@calcom/lib/isCronAuthorized";
import { getStripe } from "@lib/billing/stripePlans";
import { defaultResponderForAppDir } from "app/api/defaultResponderForAppDir";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

// Hourly from cron: team plans are priced per person, so Stripe's quantity follows the number of
// accepted members. Stripe prorates the change on the next invoice.
async function postHandler(request: NextRequest) {
  if (!isCronAuthorized(request)) {
    return NextResponse.json({ message: "Not authenticated" }, { status: 401 });
  }
  const stripe = getStripe();
  if (!isBillingEnabled() || !stripe) return NextResponse.json({ skipped: "billing off" });

  const repo = new PlanRepository();
  const teamPlans = await repo.findLiveTeamPlansWithStripe();

  let updated = 0;
  for (const plan of teamPlans) {
    if (!plan.teamId || !plan.stripeSubscriptionId) continue;
    const members = Math.max(1, await repo.countAcceptedMembers(plan.teamId));
    if (members === plan.seats) continue;
    const subscription = await stripe.subscriptions.retrieve(plan.stripeSubscriptionId);
    const item = subscription.items.data[0];
    if (!item) continue;
    await stripe.subscriptionItems.update(item.id, {
      quantity: members,
      proration_behavior: "create_prorations",
    });
    await repo.updateByStripeSubscriptionId(plan.stripeSubscriptionId, { seats: members });
    updated++;
  }
  return NextResponse.json({ teams: teamPlans.length, updated });
}

export const POST = defaultResponderForAppDir(postHandler);
