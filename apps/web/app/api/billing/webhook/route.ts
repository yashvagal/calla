import { getStripe, syncSubscription } from "@lib/billing/stripePlans";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import type Stripe from "stripe";

// Signed Stripe events only. Subscription events carry the full object, and checkout completion
// fetches it, so the stored plan always ends up matching Stripe.
export async function POST(request: NextRequest) {
  const stripe = getStripe();
  const secret = process.env.BILLING_STRIPE_WEBHOOK_SECRET;
  const signature = request.headers.get("stripe-signature");
  if (!stripe || !secret) return NextResponse.json({ message: "Billing is not configured" }, { status: 404 });
  if (!signature) return NextResponse.json({ message: "Missing signature" }, { status: 400 });

  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, secret);
  } catch {
    return NextResponse.json({ message: "Invalid signature" }, { status: 400 });
  }

  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode === "subscription" && typeof session.subscription === "string") {
        const subscription = await stripe.subscriptions.retrieve(session.subscription);
        return NextResponse.json(await syncSubscription(subscription));
      }
      return NextResponse.json({ ignored: "not a subscription checkout" });
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      // Re-read through the API: the client is pinned to an API version that still has
      // current_period_end on the subscription, while the endpoint's version may not.
      const { id } = event.data.object as Stripe.Subscription;
      return NextResponse.json(await syncSubscription(await stripe.subscriptions.retrieve(id)));
    }
    default:
      return NextResponse.json({ ignored: event.type });
  }
}
