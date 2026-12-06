"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { TextField } from "@calcom/ui/components/form";
import { Icon } from "@calcom/ui/components/icon";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { showToast } from "@calcom/ui/components/toast";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

const ROLE_KEY = { OWNER: "owner", ADMIN: "admin", MEMBER: "member" } as const;

export default function TeamsListView() {
  const { t } = useLocale();
  const router = useRouter();
  const utils = trpc.useUtils();
  const { data: teams, isPending } = trpc.viewer.teams.list.useQuery();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");

  const create = trpc.viewer.teams.create.useMutation({
    onSuccess: async (team) => {
      showToast(t("team_created"), "success");
      await utils.viewer.teams.list.invalidate();
      router.push(`/settings/teams/${team.id}`);
    },
    onError: (error) => showToast(error.message, "error"),
  });

  return (
    <div className="space-y-8">
      <section>
        {isPending ? (
          <div className="space-y-3">
            <SkeletonText className="h-12 w-full" />
            <SkeletonText className="h-12 w-full" />
          </div>
        ) : teams && teams.length > 0 ? (
          <ul className="border-subtle divide-subtle divide-y rounded-lg border">
            {teams.map((team) => (
              <li key={team.id}>
                <Link
                  href={`/settings/teams/${team.id}`}
                  className="hover:bg-subtle focus-visible:bg-subtle flex items-center gap-4 px-4 py-3 transition-colors focus-visible:outline-none">
                  <span className="bg-emphasis text-emphasis flex h-10 w-10 shrink-0 items-center justify-center rounded-md font-semibold">
                    {team.name.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="text-emphasis block truncate font-medium">{team.name}</span>
                    <span className="text-subtle block truncate text-sm">
                      /team/{team.slug} · {t("number_member", { count: team.memberCount })}
                    </span>
                  </span>
                  <Badge variant="gray">{t(ROLE_KEY[team.role])}</Badge>
                  <Icon name="chevron-right" className="text-subtle h-4 w-4 shrink-0" />
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-subtle text-sm">{t("no_teams")}</p>
        )}
      </section>

      <section className="border-subtle rounded-lg border p-4 sm:p-6">
        <h2 className="text-emphasis text-base font-semibold">{t("create_team")}</h2>
        <p className="text-subtle mt-1 text-sm">{t("create_team_description")}</p>
        <form
          className="mt-5 space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate({ name, slug: slug.trim() || undefined });
          }}>
          <TextField
            label={t("team_name")}
            value={name}
            required
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
          <TextField
            label={t("team_url")}
            addOnLeading="/team/"
            value={slug}
            maxLength={60}
            hint={t("team_link_hint")}
            onChange={(e) => setSlug(e.target.value)}
          />
          <Button type="submit" loading={create.isPending} disabled={!name.trim()}>
            {t("create_team")}
          </Button>
        </form>
      </section>
    </div>
  );
}
