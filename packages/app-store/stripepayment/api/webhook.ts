import { handlePaymentSuccess } from "@calcom/app-store/_utils/payments/handlePaymentSuccess";
import { HttpError as HttpCode } from "@calcom/lib/http-error";
import logger from "@calcom/lib/logger";
import { getServerErrorFromUnknown } from "@calcom/lib/server/getServerErrorFromUnknown";
import { distributedTracing } from "@calcom/lib/tracing/factory";
import prisma from "@calcom/prisma";
import type { NextApiRequest, NextApiResponse } from "next";
import getRawBody from "raw-body";
import Stripe from "stripe";
import { metadata as appConfig } from "../_metadata";
import { getStripeAppKeys } from "../lib/getStripeAppKeys";

const log = logger.getSubLogger({ prefix: ["[stripepayment/webhook]"] });

export const config = {
  api: {
    bodyParser: false,
  },
};

// Paid bookings: the guest pays on the host's own connected Stripe account; Stripe sends the Connect
// event here, and a succeeded payment confirms the booking (emails, calendar event) like any other app.
async function handlePaymentIntentSucceeded(paymentIntentId: string) {
  const payment = await prisma.payment.findFirst({
    where: { externalId: paymentIntentId },
    select: { id: true, bookingId: true, success: true },
  });
  if (!payment?.bookingId) throw new HttpCode({ statusCode: 202, message: "Payment not found" });
  if (payment.success) return;
  const traceContext = distributedTracing.createTrace("stripe_payment_webhook", {
    meta: { paymentId: payment.id, bookingId: payment.bookingId },
  });
  await handlePaymentSuccess({
    paymentId: payment.id,
    bookingId: payment.bookingId,
    appSlug: appConfig.slug,
    traceContext,
  });
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  try {
    if (req.method !== "POST") throw new HttpCode({ statusCode: 405, message: "Method Not Allowed" });
    const signature = req.headers["stripe-signature"];
    if (typeof signature !== "string") throw new HttpCode({ statusCode: 400, message: "Missing signature" });

    const { client_secret, webhook_secret } = await getStripeAppKeys();
    const stripe = new Stripe(client_secret, { apiVersion: "2020-08-27" });
    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(await getRawBody(req), signature, webhook_secret);
    } catch {
      throw new HttpCode({ statusCode: 400, message: "Invalid signature" });
    }

    if (event.type === "payment_intent.succeeded") {
      await handlePaymentIntentSucceeded((event.data.object as Stripe.PaymentIntent).id);
    }
    res.status(200).json({ received: true });
  } catch (error) {
    const serverError = getServerErrorFromUnknown(error);
    if (serverError.statusCode >= 500) log.error("Stripe payment webhook failed", serverError.message);
    res.status(serverError.statusCode).json({ message: serverError.message });
  }
}
