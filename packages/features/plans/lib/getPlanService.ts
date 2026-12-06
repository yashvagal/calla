import { PlanRepository } from "@calcom/features/plans/repositories/PlanRepository";
import { PlanService } from "@calcom/features/plans/services/PlanService";

export function getPlanService() {
  return new PlanService(new PlanRepository());
}

// Checkout can only start when the Stripe key and all four prices are configured.
export function arePaymentsReady() {
  return Boolean(
    process.env.BILLING_STRIPE_SECRET_KEY &&
      process.env.BILLING_PRICE_PERSONAL_MONTH &&
      process.env.BILLING_PRICE_PERSONAL_YEAR &&
      process.env.BILLING_PRICE_TEAM_MONTH &&
      process.env.BILLING_PRICE_TEAM_YEAR
  );
}
