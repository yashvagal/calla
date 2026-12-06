import { _generateMetadata, getTranslate } from "app/_utils";

import SettingsHeader from "@calcom/features/settings/appDir/SettingsHeader";

import TeamsListView from "~/settings/teams/teams-list-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("teams"),
    (t) => t("teams_settings_description"),
    undefined,
    undefined,
    "/settings/teams"
  );

const Page = async () => {
  const t = await getTranslate();

  return (
    <SettingsHeader title={t("teams")} description={t("teams_settings_description")} borderInShellHeader={true}>
      <TeamsListView />
    </SettingsHeader>
  );
};

export default Page;
