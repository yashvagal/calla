"use client";

import { WEBSITE_URL } from "@calcom/lib/constants";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { trpc } from "@calcom/trpc/react";
import type { RouterOutputs } from "@calcom/trpc/react";
import { Avatar } from "@calcom/ui/components/avatar";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { ConfirmationDialogContent, Dialog, DialogTrigger } from "@calcom/ui/components/dialog";
import { Select, SettingsToggle, TextAreaField, TextField } from "@calcom/ui/components/form";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { showToast } from "@calcom/ui/components/toast";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

type TeamData = RouterOutputs["viewer"]["teams"]["get"];
type Role = TeamData["viewerRole"];

const ROLE_KEY = { OWNER: "owner", ADMIN: "admin", MEMBER: "member" } as const;

function useRoleOptions(viewerRole: Role) {
  const { t } = useLocale();
  const roles: Role[] = viewerRole === "OWNER" ? ["MEMBER", "ADMIN", "OWNER"] : ["MEMBER", "ADMIN"];
  return roles.map((value) => ({ value, label: t(ROLE_KEY[value]) }));
}

function ProfileSection({ data }: { data: TeamData }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const canEdit = data.viewerRole !== "MEMBER";
  const [name, setName] = useState(data.team.name);
  const [slug, setSlug] = useState(data.team.slug ?? "");
  const [bio, setBio] = useState(data.team.bio ?? "");

  useEffect(() => {
    setName(data.team.name);
    setSlug(data.team.slug ?? "");
    setBio(data.team.bio ?? "");
  }, [data.team]);

  const update = trpc.viewer.teams.update.useMutation({
    onSuccess: async () => {
      showToast(t("team_updated_successfully"), "success");
      await Promise.all([utils.viewer.teams.get.invalidate(), utils.viewer.teams.list.invalidate()]);
    },
    onError: (error) => showToast(error.message, "error"),
  });

  return (
    <section className="border-subtle rounded-lg border p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h2 className="text-emphasis text-base font-semibold">{t("profile")}</h2>
        {data.team.slug && (
          <Button
            color="secondary"
            size="sm"
            EndIcon="external-link"
            href={`${WEBSITE_URL}/team/${data.team.slug}`}
            target="_blank">
            {t("view_public_page")}
          </Button>
        )}
      </div>
      <form
        className="mt-5 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          update.mutate({ teamId: data.team.id, name, slug, bio: bio.trim() || null });
        }}>
        <TextField
          label={t("team_name")}
          value={name}
          required
          maxLength={60}
          disabled={!canEdit}
          onChange={(e) => setName(e.target.value)}
        />
        <TextField
          label={t("team_url")}
          addOnLeading="/team/"
          value={slug}
          required
          maxLength={60}
          disabled={!canEdit}
          onChange={(e) => setSlug(e.target.value)}
        />
        <TextAreaField
          name="bio"
          label={t("about")}
          value={bio}
          rows={3}
          maxLength={500}
          disabled={!canEdit}
          onChange={(e) => setBio(e.target.value)}
        />
        {canEdit && (
          <Button type="submit" loading={update.isPending} disabled={!name.trim() || !slug.trim()}>
            {t("save")}
          </Button>
        )}
      </form>
      <div className="border-subtle mt-6 border-t pt-6">
        <SettingsToggle
          toggleSwitchAtTheEnd
          title={t("show_book_a_team_member")}
          description={t("show_book_a_team_member_description")}
          checked={!data.team.hideBookATeamMember}
          disabled={!canEdit || update.isPending}
          onCheckedChange={(checked) =>
            update.mutate({ teamId: data.team.id, hideBookATeamMember: !checked })
          }
        />
      </div>
    </section>
  );
}

function MembersSection({ data, viewerId }: { data: TeamData; viewerId?: number }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const canManage = data.viewerRole !== "MEMBER";
  const roleOptions = useRoleOptions(data.viewerRole);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("MEMBER");
  const refresh = () =>
    Promise.all([utils.viewer.teams.get.invalidate(), utils.viewer.teams.list.invalidate()]);
  const onError = (error: { message: string }) => showToast(error.message, "error");

  const addMember = trpc.viewer.teams.addMember.useMutation({
    onSuccess: async () => {
      showToast(t("member_added"), "success");
      setEmail("");
      setRole("MEMBER");
      await refresh();
    },
    onError,
  });
  const changeRole = trpc.viewer.teams.changeRole.useMutation({
    onSuccess: async () => {
      showToast(t("role_updated"), "success");
      await refresh();
    },
    onError,
  });
  const removeMember = trpc.viewer.teams.removeMember.useMutation({
    onSuccess: async () => {
      showToast(t("member_removed"), "success");
      await refresh();
    },
    onError,
  });

  return (
    <section className="border-subtle rounded-lg border p-4 sm:p-6">
      <h2 className="text-emphasis text-base font-semibold">{t("members")}</h2>
      <ul className="divide-subtle mt-4 divide-y">
        {data.members.map((member) => {
          const isSelf = member.id === viewerId;
          const canEditThis =
            canManage && !isSelf && (member.role !== "OWNER" || data.viewerRole === "OWNER");
          return (
            <li key={member.id} className="flex flex-wrap items-center gap-3 py-3">
              <Avatar size="sm" alt={member.name ?? member.email} imageSrc={member.avatarUrl ?? undefined} />
              <div className="min-w-0 flex-1">
                <p className="text-emphasis truncate text-sm font-medium">
                  {member.name || member.email}
                  {isSelf && <span className="text-subtle font-normal"> ({t("you")})</span>}
                </p>
                <p className="text-subtle truncate text-sm">{member.email}</p>
              </div>
              {canEditThis ? (
                <div className="w-32">
                  <Select
                    size="sm"
                    aria-label={t("role")}
                    options={roleOptions}
                    value={roleOptions.find((o) => o.value === member.role)}
                    isDisabled={changeRole.isPending}
                    onChange={(option) =>
                      option &&
                      option.value !== member.role &&
                      changeRole.mutate({ teamId: data.team.id, memberId: member.id, role: option.value })
                    }
                  />
                </div>
              ) : (
                <Badge variant="gray">{t(ROLE_KEY[member.role])}</Badge>
              )}
              {canEditThis && (
                <Dialog>
                  <DialogTrigger asChild>
                    <Button
                      color="minimal"
                      variant="icon"
                      StartIcon="trash-2"
                      aria-label={t("remove_member")}
                      tooltip={t("remove_member")}
                    />
                  </DialogTrigger>
                  <ConfirmationDialogContent
                    variety="danger"
                    title={t("remove_member_title", { name: member.name || member.email })}
                    confirmBtnText={t("remove")}
                    isPending={removeMember.isPending}
                    onConfirm={() => removeMember.mutate({ teamId: data.team.id, memberId: member.id })}>
                    {t("remove_member_description")}
                  </ConfirmationDialogContent>
                </Dialog>
              )}
            </li>
          );
        })}
      </ul>

      {canManage && (
        <div className="border-subtle mt-4 border-t pt-5">
          <h3 className="text-emphasis text-sm font-semibold">{t("add_team_member")}</h3>
          <p className="text-subtle mt-1 text-sm">{t("add_team_member_description")}</p>
          <form
            className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              addMember.mutate({ teamId: data.team.id, email, role });
            }}>
            <div className="flex-1">
              <TextField
                type="email"
                label={t("email")}
                placeholder="name@example.com"
                value={email}
                required
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
            <div className="sm:w-36">
              <Select
                aria-label={t("role")}
                options={roleOptions}
                value={roleOptions.find((o) => o.value === role)}
                onChange={(option) => option && setRole(option.value)}
              />
            </div>
            <Button type="submit" loading={addMember.isPending} disabled={!email.trim()}>
              {t("add")}
            </Button>
          </form>
        </div>
      )}
    </section>
  );
}

function DangerSection({ data, viewerId }: { data: TeamData; viewerId?: number }) {
  const { t } = useLocale();
  const router = useRouter();
  const utils = trpc.useUtils();
  const onError = (error: { message: string }) => showToast(error.message, "error");
  const goBack = async (message: string) => {
    showToast(message, "success");
    await utils.viewer.teams.list.invalidate();
    router.push("/settings/teams");
  };
  const leave = trpc.viewer.teams.removeMember.useMutation({ onSuccess: () => goBack(t("left_team")), onError });
  const remove = trpc.viewer.teams.delete.useMutation({ onSuccess: () => goBack(t("team_deleted")), onError });

  return (
    <section className="border-error rounded-lg border p-4 sm:p-6">
      <h2 className="text-emphasis text-base font-semibold">{t("danger_zone")}</h2>
      <div className="mt-4 flex flex-wrap gap-3">
        {viewerId && (
          <Dialog>
            <DialogTrigger asChild>
              <Button color="secondary" StartIcon="log-out">
                {t("leave_team")}
              </Button>
            </DialogTrigger>
            <ConfirmationDialogContent
              variety="warning"
              title={t("leave_team_title")}
              confirmBtnText={t("leave")}
              isPending={leave.isPending}
              onConfirm={() => leave.mutate({ teamId: data.team.id, memberId: viewerId })}>
              {t("leave_team_description")}
            </ConfirmationDialogContent>
          </Dialog>
        )}
        {data.viewerRole === "OWNER" && (
          <Dialog>
            <DialogTrigger asChild>
              <Button color="destructive" StartIcon="trash-2">
                {t("delete_team")}
              </Button>
            </DialogTrigger>
            <ConfirmationDialogContent
              variety="danger"
              title={t("delete_team_title")}
              confirmBtnText={t("delete_team")}
              isPending={remove.isPending}
              onConfirm={() => remove.mutate({ teamId: data.team.id })}>
              {t("delete_team_description")}
            </ConfirmationDialogContent>
          </Dialog>
        )}
      </div>
    </section>
  );
}

export default function TeamView({ teamId }: { teamId: number }) {
  const { t } = useLocale();
  const { data: me } = trpc.viewer.me.get.useQuery();
  const { data, isPending, error } = trpc.viewer.teams.get.useQuery({ teamId });

  if (isPending) {
    return (
      <div className="space-y-4">
        <SkeletonText className="h-40 w-full" />
        <SkeletonText className="h-40 w-full" />
      </div>
    );
  }
  if (error || !data) {
    return (
      <div className="border-subtle rounded-lg border p-6 text-center">
        <p className="text-emphasis font-medium">{error?.message ?? t("team_not_found")}</p>
        <Button color="secondary" href="/settings/teams" className="mt-4">
          {t("teams")}
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <ProfileSection data={data} />
      <MembersSection data={data} viewerId={me?.id} />
      <DangerSection data={data} viewerId={me?.id} />
    </div>
  );
}
