import { getServerSession } from "@calcom/features/auth/lib/getServerSession";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import type { PageProps } from "app/_types";
import { _generateMetadata } from "app/_utils";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import MinuetConnectView from "~/minuet/connect-view";

export const generateMetadata = async () =>
  await _generateMetadata(
    (t) => t("minuet_connect_title"),
    (t) => t("minuet_connect_description"),
    undefined,
    undefined,
    "/minuet/connect"
  );

const Page = async ({ searchParams }: PageProps) => {
  const params = await searchParams;
  const code = typeof params?.code === "string" ? params.code : "";
  const session = await getServerSession({ req: buildLegacyRequest(await headers(), await cookies()) });
  if (!session?.user?.id) {
    const back = `/minuet/connect${code ? `?code=${encodeURIComponent(code)}` : ""}`;
    return redirect(`/auth/login?callbackUrl=${encodeURIComponent(back)}`);
  }
  return <MinuetConnectView code={code} email={session.user.email ?? ""} />;
};

export default Page;
