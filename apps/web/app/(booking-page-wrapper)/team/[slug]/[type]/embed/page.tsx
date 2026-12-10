import { loadTranslations } from "@calcom/i18n/server";
import { buildLegacyCtx } from "@lib/buildLegacyCtx";
import { getServerSideProps } from "@server/lib/team/[slug]/[type]/getServerSideProps";
import type { PageProps } from "app/_types";
import { CustomI18nProvider } from "app/CustomI18nProvider";
import withEmbedSsrAppDir from "app/WithEmbedSSR";
import { cookies, headers } from "next/headers";
import type { PageProps as TeamTypePageProps } from "~/teams/team-type-public-view";
import TeamTypePage from "~/teams/team-type-public-view";

// Team booking pages had no embed route, so a site embedding a team meeting type with Calla's
// embed script (calLink "team/<slug>/<type>") got a 404 inside the frame.
export const generateMetadata = async () => {
  return {
    robots: {
      follow: false,
      index: false,
    },
  };
};

const getData = withEmbedSsrAppDir<TeamTypePageProps>(getServerSideProps);

const ServerPage = async ({ params, searchParams }: PageProps) => {
  const legacyCtx = buildLegacyCtx(await headers(), await cookies(), await params, await searchParams);
  const props = await getData(legacyCtx);

  const locale = props.eventData?.interfaceLanguage;
  if (locale) {
    const ns = "common";
    const translations = await loadTranslations(locale, ns);
    return (
      <CustomI18nProvider translations={translations} locale={locale} ns={ns}>
        <TeamTypePage {...props} />
      </CustomI18nProvider>
    );
  }
  return <TeamTypePage {...props} />;
};

export default ServerPage;
