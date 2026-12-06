import { loadTranslations } from "@calcom/i18n/server";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { buildLegacyCtx, decodeParams } from "@lib/buildLegacyCtx";
import { getServerSideProps } from "@server/lib/team/[slug]/[type]/getServerSideProps";
import type { PageProps } from "app/_types";
import { generateMeetingMetadata } from "app/_utils";
import { CustomI18nProvider } from "app/CustomI18nProvider";
import { withAppDirSsr } from "app/WithAppDirSsr";
import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import type { PageProps as TeamTypePageProps } from "~/teams/team-type-public-view";
import TeamTypePage from "~/teams/team-type-public-view";

const getData: (ctx: ReturnType<typeof buildLegacyCtx>) => Promise<TeamTypePageProps> =
  withAppDirSsr<TeamTypePageProps>(getServerSideProps);

const ServerPage = async ({ params, searchParams }: PageProps): Promise<JSX.Element> => {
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

export const generateMetadata = async ({ params, searchParams }: PageProps): Promise<Metadata> => {
  const legacyCtx = buildLegacyCtx(await headers(), await cookies(), await params, await searchParams);
  const props = await getData(legacyCtx);
  const { booking, eventData } = props;
  const title = eventData?.title ?? "";
  const teamName = eventData?.team?.name ?? eventData?.profile?.name ?? "";
  const decoded = decodeParams(await params);
  const metadata = await generateMeetingMetadata(
    {
      title,
      profile: { name: teamName, image: eventData?.profile.image },
      users: eventData?.subsetOfUsers.map((u) => ({ name: `${u.name}`, username: `${u.username}` })) || [],
    },
    (t) => `${booking?.uid ? t("reschedule") : ""} ${title} | ${teamName}`,
    (t) => `${booking?.uid ? t("reschedule") : ""} ${title}`,
    false,
    WEBAPP_URL,
    `/team/${decoded.slug}/${decoded.type}`
  );
  return {
    ...metadata,
    robots: { follow: !eventData?.hidden, index: !eventData?.hidden },
  };
};

export default ServerPage;
