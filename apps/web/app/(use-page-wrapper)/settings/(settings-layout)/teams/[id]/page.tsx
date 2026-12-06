import { _generateMetadata, getTranslate } from "app/_utils";
import { notFound } from "next/navigation";

import SettingsHeader from "@calcom/features/settings/appDir/SettingsHeader";

import TeamView from "~/settings/teams/team-view";

export const generateMetadata = async ({ params }: { params: Promise<{ id: string }> }) =>
  await _generateMetadata(
    (t) => t("team_settings"),
    (t) => t("team_settings_description"),
    undefined,
    undefined,
    `/settings/teams/${(await params).id}`
  );

// Access is checked by the teams API, which answers "not found" to anyone outside the team.
const Page = async ({ params }: { params: Promise<{ id: string }> }) => {
  const teamId = Number((await params).id);
  if (!Number.isInteger(teamId) || teamId <= 0) notFound();
  const t = await getTranslate();

  return (
    <SettingsHeader
      title={t("team_settings")}
      description={t("team_settings_description")}
      borderInShellHeader={true}>
      <TeamView teamId={teamId} />
    </SettingsHeader>
  );
};

export default Page;
