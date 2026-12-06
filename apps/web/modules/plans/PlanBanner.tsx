"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import Link from "next/link";

const DAY_MS = 24 * 60 * 60 * 1000;
const WARN_DAYS = 5;

// Calla only: nudges near the end of the trial and explains a paused booking page.
export function PlanBanner() {
  const { t } = useLocale();
  const { data } = trpc.viewer.plans.status.useQuery(undefined, { staleTime: 5 * 60 * 1000 });
  if (!data?.billingEnabled) return null;

  const plan = data.personal;
  let message: string | null = null;
  let urgent = false;
  if (plan.status === "TRIALING" && plan.trialEndsAt) {
    const days = Math.ceil((new Date(plan.trialEndsAt).getTime() - Date.now()) / DAY_MS);
    if (days <= WARN_DAYS) message = t("plan_banner_trial_ending", { count: Math.max(0, days) });
  } else if (plan.status === "PAST_DUE") {
    message = t("plan_banner_past_due");
    urgent = true;
  } else if (plan.status === "EXPIRED" || plan.status === "CANCELED") {
    message = t("plan_banner_paused");
    urgent = true;
  }
  if (!message) return null;

  return (
    <div
      role="status"
      className={
        urgent
          ? "bg-error text-error flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-sm"
          : "bg-cal-info text-info flex flex-wrap items-center justify-center gap-x-3 gap-y-1 px-4 py-2 text-sm"
      }>
      <span>{message}</span>
      <Link href="/settings/my-account/billing" className="font-semibold underline underline-offset-2">
        {t("plan_banner_cta")}
      </Link>
    </div>
  );
}
