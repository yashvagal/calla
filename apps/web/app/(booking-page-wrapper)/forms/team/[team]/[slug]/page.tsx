import { getRoutingFormService } from "@calcom/features/routing-forms/lib/getRoutingFormService";
import type { PageProps } from "app/_types";
import { notFound } from "next/navigation";
import PublicRoutingForm from "~/routing-forms/public-routing-form";

export const metadata = { robots: { index: false, follow: true } };

export default async function TeamRoutingFormPage({ params }: PageProps) {
  const { team, slug } = (await params) as { team: string; slug: string };
  const target = { teamSlug: decodeURIComponent(team).toLowerCase() };
  const form = await getRoutingFormService().getPublic(target, slug);
  if (!form) notFound();
  return <PublicRoutingForm target={target} slug={slug} {...form} />;
}
