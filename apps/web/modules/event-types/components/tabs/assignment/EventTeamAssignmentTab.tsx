"use client";

import AssignAllTeamMembers from "@calcom/features/eventtypes/components/AssignAllTeamMembers";
import type { CheckedSelectOption } from "@calcom/features/eventtypes/components/CheckedTeamSelect";
import { CheckedTeamSelect } from "@calcom/features/eventtypes/components/CheckedTeamSelect";
import type { EventTypeSetupProps, FormValues, Host } from "@calcom/features/eventtypes/lib/types";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { SchedulingType } from "@calcom/prisma/enums";
import { RadioAreaGroup } from "@calcom/ui/components/radio";
import type { TeamMembers } from "@calcom/web/modules/event-types/components/EventType";
import { useMemo, useState } from "react";
import { useFormContext } from "react-hook-form";

// Clean-room replacement for the commercial assignment tab that was stripped from the fork.
// Team event types are round robin (one host per booking, rotating) or collective (every
// host attends). In round robin, "fixed" hosts join every booking on top of the rotating one.

type Props = {
  team: EventTypeSetupProps["team"];
  teamMembers: TeamMembers;
  eventType?: EventTypeSetupProps["eventType"];
  orgId?: number | null;
};

const DEFAULT_PRIORITY = 2;
const DEFAULT_WEIGHT = 100;

function toHost(option: CheckedSelectOption, isFixed: boolean): Host {
  return {
    userId: Number(option.value),
    isFixed,
    priority: option.priority ?? DEFAULT_PRIORITY,
    weight: option.weight ?? DEFAULT_WEIGHT,
    scheduleId: option.defaultScheduleId ?? null,
    groupId: null,
  };
}

export default function EventTeamAssignmentTab({ team, teamMembers }: Props) {
  const { t } = useLocale();
  const { watch, setValue, getValues } = useFormContext<FormValues>();
  const schedulingType = watch("schedulingType") ?? SchedulingType.ROUND_ROBIN;
  const hosts = watch("hosts") ?? [];
  const [assignAll, setAssignAll] = useState<boolean>(getValues("assignAllTeamMembers") ?? false);

  const options: CheckedSelectOption[] = useMemo(
    () =>
      teamMembers.map((member) => ({
        value: String(member.id),
        label: member.name || member.email,
        avatar: member.avatar,
        defaultScheduleId: member.defaultScheduleId ?? null,
        groupId: null,
      })),
    [teamMembers]
  );
  const optionByUserId = useMemo(() => new Map(options.map((o) => [Number(o.value), o])), [options]);

  const asOptions = (list: Host[]): CheckedSelectOption[] =>
    list
      .map((host) => {
        const option = optionByUserId.get(host.userId);
        return option
          ? { ...option, isFixed: host.isFixed, priority: host.priority, weight: host.weight }
          : null;
      })
      .filter((option): option is NonNullable<typeof option> => option !== null);

  const fixedHosts = hosts.filter((host) => host.isFixed);
  const rotatingHosts = hosts.filter((host) => !host.isFixed);

  const setHosts = (next: Host[]) => setValue("hosts", next, { shouldDirty: true });

  const changeSchedulingType = (next: SchedulingType) => {
    setValue("schedulingType", next, { shouldDirty: true });
    if (next === SchedulingType.COLLECTIVE) {
      setHosts(hosts.map((host) => ({ ...host, isFixed: true })));
    } else if (rotatingHosts.length === 0) {
      setHosts(hosts.map((host) => ({ ...host, isFixed: false })));
    }
  };

  const addEveryone = () =>
    setHosts(options.map((option) => toHost(option, schedulingType === SchedulingType.COLLECTIVE)));

  if (!team) return null;

  return (
    <div className="space-y-6">
      <section className="border-subtle rounded-lg border p-4 sm:p-6">
        <h2 className="text-emphasis text-base font-semibold">{t("assignment")}</h2>
        <p className="text-subtle mt-1 text-sm">{t("assignment_tab_description")}</p>
        <RadioAreaGroup.Group
          value={schedulingType}
          onValueChange={(value) => changeSchedulingType(value as SchedulingType)}
          className="mt-4 grid gap-3 sm:grid-cols-2">
          <RadioAreaGroup.Item value={SchedulingType.ROUND_ROBIN} className="h-full">
            <strong className="text-emphasis block text-sm font-semibold">{t("round_robin")}</strong>
            <span className="text-subtle mt-1 block text-sm">{t("round_robin_description")}</span>
          </RadioAreaGroup.Item>
          <RadioAreaGroup.Item value={SchedulingType.COLLECTIVE} className="h-full">
            <strong className="text-emphasis block text-sm font-semibold">{t("collective")}</strong>
            <span className="text-subtle mt-1 block text-sm">{t("collective_description")}</span>
          </RadioAreaGroup.Item>
        </RadioAreaGroup.Group>
      </section>

      <section className="border-subtle rounded-lg border p-4 sm:p-6">
        <h2 className="text-emphasis text-base font-semibold">{t("hosts")}</h2>
        <div className="mt-4">
          <AssignAllTeamMembers
            assignAllTeamMembers={assignAll}
            setAssignAllTeamMembers={setAssignAll}
            onActive={addEveryone}
          />
        </div>

        {schedulingType === SchedulingType.COLLECTIVE ? (
          <div className="mt-5">
            <p className="text-emphasis text-sm font-medium">{t("hosts_who_attend_every_booking")}</p>
            <div className="mt-2">
              <CheckedTeamSelect
                isDisabled={assignAll}
                options={options}
                value={asOptions(fixedHosts)}
                groupId={null}
                placeholder={t("add_hosts")}
                onChange={(selected) => setHosts(selected.map((option) => toHost(option, true)))}
              />
            </div>
          </div>
        ) : (
          <>
            <div className="mt-5">
              <p className="text-emphasis text-sm font-medium">{t("round_robin_hosts")}</p>
              <p className="text-subtle text-sm">{t("round_robin_hosts_description")}</p>
              <div className="mt-2">
                <CheckedTeamSelect
                  isDisabled={assignAll}
                  options={options.filter((o) => !fixedHosts.some((h) => h.userId === Number(o.value)))}
                  value={asOptions(rotatingHosts)}
                  groupId={null}
                  placeholder={t("add_hosts")}
                  onChange={(selected) =>
                    setHosts([...fixedHosts, ...selected.map((option) => toHost(option, false))])
                  }
                />
              </div>
            </div>
            <div className="mt-2">
              <p className="text-emphasis text-sm font-medium">{t("fixed_hosts")}</p>
              <p className="text-subtle text-sm">{t("fixed_hosts_description")}</p>
              <div className="mt-2">
                <CheckedTeamSelect
                  isDisabled={assignAll}
                  options={options.filter((o) => !rotatingHosts.some((h) => h.userId === Number(o.value)))}
                  value={asOptions(fixedHosts)}
                  groupId={null}
                  placeholder={t("add_hosts")}
                  onChange={(selected) =>
                    setHosts([...selected.map((option) => toHost(option, true)), ...rotatingHosts])
                  }
                />
              </div>
            </div>
          </>
        )}

        {hosts.length === 0 && <p className="text-attention mt-2 text-sm">{t("no_hosts_warning")}</p>}
      </section>
    </div>
  );
}
