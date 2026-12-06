import SettingsHeader from "@calcom/features/settings/appDir/SettingsHeader";
import { _generateMetadata, getTranslate } from "app/_utils";
import CustomDomainView from "~/custom-domains/custom-domain-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("custom_domain"),
    (t) => t("custom_domain_description"),
    undefined,
    undefined,
    "/settings/my-account/custom-domain"
  );

const Page = async () => {
  const t = await getTranslate();
  return (
    <SettingsHeader title={t("custom_domain")} description={t("custom_domain_description")} borderInShellHeader={true}>
      <CustomDomainView />
    </SettingsHeader>
  );
};

export default Page;
