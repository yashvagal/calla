"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import type { RouterOutputs } from "@calcom/trpc/react";
import { trpc } from "@calcom/trpc/react";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { showToast } from "@calcom/ui/components/toast";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

type Status = RouterOutputs["viewer"]["plans"]["status"];
type Plan = Status["personal"];
type Tier = "PERSONAL" | "TEAM";
type Interval = "MONTH" | "YEAR";

// Mirrors the prices on calla.studiko.app. Stripe holds the real prices; these are for display.
const PRICES: Record<Tier, Record<Interval, number>> = {
  PERSONAL: { MONTH: 8, YEAR: 6 },
  TEAM: { MONTH: 14, YEAR: 12 },
};

const DAY_MS = 24 * 60 * 60 * 1000;

function useStatusLine(plan: Plan) {
  const { t } = useLocale();
  if (plan.status === "TRIALING" && plan.trialEndsAt) {
    const days = Math.max(0, Math.ceil((new Date(plan.trialEndsAt).getTime() - Date.now()) / DAY_MS));
    return { label: t("plan_trial_days_left", { count: days }), tone: "blue" as const };
  }
  if (plan.comped) return { label: t("plan_comped_badge"), tone: "green" as const };
  if (plan.status === "ACTIVE") return { label: t("plan_active"), tone: "green" as const };
  if (plan.status === "PAST_DUE") return { label: t("plan_past_due"), tone: "orange" as const };
  return { label: t("plan_paused"), tone: "red" as const };
}

async function postJson(path: string, body: unknown) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await response.json().catch(() => ({}))) as { url?: string; message?: string };
  if (!response.ok || !data.url) throw new Error(data.message || "Something went wrong");
  return data.url;
}

function PlanCard({
  title,
  description,
  tier,
  plan,
  perPerson,
  paymentsReady,
  teamId,
}: {
  title: string;
  description: string;
  tier: Tier;
  plan: Plan;
  perPerson?: number;
  paymentsReady: boolean;
  teamId?: number;
}) {
  const { t } = useLocale();
  const status = useStatusLine(plan);
  const [busy, setBusy] = useState<string | null>(null);

  const go = async (key: string, path: string, body: unknown) => {
    setBusy(key);
    try {
      window.location.assign(await postJson(path, body));
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("something_went_wrong"), "error");
      setBusy(null);
    }
  };

  const paid = plan.hasStripeSubscription && plan.status !== "CANCELED";

  return (
    <section className="border-subtle rounded-lg border p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-emphasis text-base font-semibold">{title}</h2>
          <p className="text-subtle mt-1 text-sm">{description}</p>
        </div>
        <Badge variant={status.tone}>{status.label}</Badge>
      </div>

      {plan.comped ? (
        <p className="text-default mt-5 text-sm">{t("plan_comped")}</p>
      ) : paid ? (
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <p className="text-default text-sm">
            {plan.currentPeriodEnd
              ? t("plan_renews_on", { date: new Date(plan.currentPeriodEnd).toLocaleDateString() })
              : null}
          </p>
          <Button
            color="secondary"
            loading={busy === "portal"}
            onClick={() => go("portal", "/api/billing/portal", teamId ? { teamId } : {})}>
            {t("manage_billing")}
          </Button>
        </div>
      ) : (
        <>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {(["MONTH", "YEAR"] as const).map((interval) => {
              const price = PRICES[tier][interval];
              const key = `${tier}-${interval}`;
              return (
                <div key={interval} className="border-subtle flex flex-col rounded-md border p-4">
                  <p className="text-emphasis text-2xl font-semibold">
                    ${price}
                    <span className="text-subtle text-sm font-normal">
                      {" "}
                      {tier === "TEAM" ? t("plan_per_person_month") : t("plan_per_month")}
                    </span>
                  </p>
                  <p className="text-subtle mt-1 text-sm">
                    {interval === "YEAR" ? t("plan_billed_yearly") : t("plan_billed_monthly")}
                    {perPerson ? ` · ${t("plan_people_count", { count: perPerson })}` : ""}
                  </p>
                  <Button
                    className="mt-4 justify-center"
                    color={interval === "YEAR" ? "primary" : "secondary"}
                    disabled={!paymentsReady}
                    loading={busy === key}
                    onClick={() =>
                      go(key, "/api/billing/checkout", { tier, interval, ...(teamId ? { teamId } : {}) })
                    }>
                    {interval === "YEAR" ? t("plan_choose_yearly") : t("plan_choose_monthly")}
                  </Button>
                </div>
              );
            })}
          </div>
          {!paymentsReady && <p className="text-subtle mt-3 text-sm">{t("plan_payments_soon")}</p>}
        </>
      )}
    </section>
  );
}

export default function BillingView() {
  const { t } = useLocale();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();
  const { data, isPending } = trpc.viewer.plans.status.useQuery();

  useEffect(() => {
    const checkout = searchParams?.get("checkout");
    if (checkout === "success") {
      showToast(t("plan_checkout_success"), "success");
      void utils.viewer.plans.status.invalidate();
    }
  }, [searchParams, t, utils]);

  if (isPending) return <SkeletonText className="h-40 w-full" />;
  if (!data?.billingEnabled) {
    return <p className="text-subtle text-sm">{t("plan_billing_not_used")}</p>;
  }

  return (
    <div className="space-y-6">
      <PlanCard
        title={t("plan_personal")}
        description={t("plan_personal_description")}
        tier="PERSONAL"
        plan={data.personal}
        paymentsReady={data.paymentsReady}
      />
      {data.teams.map((team) => (
        <PlanCard
          key={team.id}
          title={t("plan_team_named", { name: team.name })}
          description={t("plan_team_description")}
          tier="TEAM"
          plan={team.plan}
          perPerson={team.memberCount}
          paymentsReady={data.paymentsReady}
          teamId={team.id}
        />
      ))}
    </div>
  );
}
