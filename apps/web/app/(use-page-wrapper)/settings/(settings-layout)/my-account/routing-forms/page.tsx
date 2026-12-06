import SettingsHeader from "@calcom/features/settings/appDir/SettingsHeader";
import { _generateMetadata, getTranslate } from "app/_utils";
import RoutingFormsView from "~/routing-forms/routing-forms-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("routing_forms"),
    (t) => t("routing_forms_description"),
    undefined,
    undefined,
    "/settings/my-account/routing-forms"
  );

const Page = async () => {
  const t = await getTranslate();
  return (
    <SettingsHeader
      title={t("routing_forms")}
      description={t("routing_forms_description")}
      borderInShellHeader={true}>
      <RoutingFormsView />
    </SettingsHeader>
  );
};

export default Page;
