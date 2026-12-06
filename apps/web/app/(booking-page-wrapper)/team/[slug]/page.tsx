import { TeamService } from "@calcom/features/teams/services/TeamService";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { isFirstPartyHost } from "@lib/customDomains/customDomainRouting";
import { getTranslate } from "app/_utils";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import TeamPublicView from "~/teams/team-public-view";

type Params = { params: Promise<{ slug: string }> };

const load = async (slug: string) => new TeamService().getPublicPage(decodeURIComponent(slug));

export const generateMetadata = async ({ params }: Params): Promise<Metadata> => {
  const { slug } = await params;
  const team = await load(slug);
  if (!team) return {};
  return {
    title: team.name,
    description: team.bio ?? undefined,
    alternates: { canonical: `${WEBAPP_URL}/team/${team.slug}` },
  };
};

const Page = async ({ params }: Params) => {
  const { slug } = await params;
  const team = await load(slug);
  if (!team) notFound();
  const t = await getTranslate();
  const onCustomDomain = !isFirstPartyHost((await headers()).get("host"));

  return (
    <TeamPublicView
      team={team}
      memberBaseUrl={onCustomDomain ? WEBAPP_URL : ""}
      labels={{
        minutes: t("minutes").toLowerCase(),
        roundRobin: t("round_robin"),
        collective: t("collective"),
        bookMember: t("book_a_team_member"),
        nothingToBook: t("no_event_types"),
      }}
    />
  );
};

export default Page;
