import type { PlanOwner, PlanUpsert } from "@calcom/features/plans/repositories/PlanRepository";
import { PlanRepository } from "@calcom/features/plans/repositories/PlanRepository";
import { WEBAPP_URL } from "@calcom/lib/constants";
import Stripe from "stripe";

// Calla's subscription billing. Every value comes from env so nothing is live until Yash adds
// the Stripe key, the webhook secret and the four price ids (test mode first).

export type Tier = "PERSONAL" | "TEAM";
export type Interval = "MONTH" | "YEAR";

const PRICE_ENV: Record<Tier, Record<Interval, string>> = {
  PERSONAL: { MONTH: "BILLING_PRICE_PERSONAL_MONTH", YEAR: "BILLING_PRICE_PERSONAL_YEAR" },
  TEAM: { MONTH: "BILLING_PRICE_TEAM_MONTH", YEAR: "BILLING_PRICE_TEAM_YEAR" },
};

export function getStripe(): Stripe | null {
  const key = process.env.BILLING_STRIPE_SECRET_KEY;
  return key ? new Stripe(key, { apiVersion: "2020-08-27" }) : null;
}

export function priceIdFor(tier: Tier, interval: Interval): string | null {
  return process.env[PRICE_ENV[tier][interval]] || null;
}

export function planForPriceId(priceId: string): { tier: Tier; interval: Interval } | null {
  for (const tier of ["PERSONAL", "TEAM"] as const) {
    for (const interval of ["MONTH", "YEAR"] as const) {
      if (priceIdFor(tier, interval) === priceId) return { tier, interval };
    }
  }
  return null;
}

export function ownerKey(owner: PlanOwner) {
  return "teamId" in owner ? `team:${owner.teamId}` : `user:${owner.userId}`;
}

export function parseOwnerKey(value: string | null | undefined): PlanOwner | null {
  const match = /^(user|team):(\d+)$/.exec(value ?? "");
  if (!match) return null;
  return match[1] === "team" ? { teamId: Number(match[2]) } : { userId: Number(match[2]) };
}

export function mapStripeStatus(status: Stripe.Subscription.Status): PlanUpsert["status"] {
  switch (status) {
    case "active":
      return "ACTIVE";
    case "trialing":
      return "TRIALING";
    case "past_due":
    case "unpaid":
      return "PAST_DUE";
    default:
      return "CANCELED";
  }
}

export async function createCheckoutUrl({
  stripe,
  owner,
  tier,
  interval,
  seats,
  email,
  existingCustomerId,
}: {
  stripe: Stripe;
  owner: PlanOwner;
  tier: Tier;
  interval: Interval;
  seats: number;
  email: string;
  existingCustomerId: string | null;
}) {
  const price = priceIdFor(tier, interval);
  if (!price) throw new Error(`Missing Stripe price for ${tier} ${interval}`);
  const key = ownerKey(owner);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    line_items: [{ price, quantity: Math.max(1, seats) }],
    ...(existingCustomerId ? { customer: existingCustomerId } : { customer_email: email }),
    client_reference_id: key,
    allow_promotion_codes: true,
    subscription_data: { metadata: { owner: key } },
    metadata: { owner: key },
    success_url: `${WEBAPP_URL}/settings/my-account/billing?checkout=success`,
    cancel_url: `${WEBAPP_URL}/settings/my-account/billing?checkout=cancelled`,
  });
  if (!session.url) throw new Error("Stripe did not return a checkout link");
  return session.url;
}

export async function createPortalUrl(stripe: Stripe, customerId: string) {
  const session = await stripe.billingPortal.sessions.create({
    customer: customerId,
    return_url: `${WEBAPP_URL}/settings/my-account/billing`,
  });
  return session.url;
}

// Stripe is the source of truth: every subscription event rewrites the stored plan, so replays
// and out-of-order deliveries settle on Stripe's latest state.
export async function syncSubscription(subscription: Stripe.Subscription, repo = new PlanRepository()) {
  const owner = parseOwnerKey(subscription.metadata?.owner);
  if (!owner) return { ignored: "subscription has no Calla owner" };
  const item = subscription.items.data[0];
  const plan = item?.price?.id ? planForPriceId(item.price.id) : null;
  if (!plan) return { ignored: "price is not a Calla plan" };

  await repo.upsertForOwner(owner, {
    tier: plan.tier,
    status: mapStripeStatus(subscription.status),
    interval: plan.interval,
    seats: item?.quantity ?? 1,
    currentPeriodEnd: new Date(subscription.current_period_end * 1000),
    stripeCustomerId:
      typeof subscription.customer === "string" ? subscription.customer : subscription.customer.id,
    stripeSubscriptionId: subscription.id,
  });
  return { synced: ownerKey(owner) };
}
