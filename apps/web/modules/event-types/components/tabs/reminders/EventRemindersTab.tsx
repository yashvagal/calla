"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import type { RouterOutputs } from "@calcom/trpc/react";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { Select, Switch, TextAreaField, TextField } from "@calcom/ui/components/form";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { showToast } from "@calcom/ui/components/toast";
import { useState } from "react";

type Reminder = RouterOutputs["viewer"]["reminders"]["list"][number];
type Timing = Reminder["timing"];
type Recipient = Reminder["recipient"];
type Unit = "minutes" | "hours" | "days";

const UNIT_MINUTES: Record<Unit, number> = { minutes: 1, hours: 60, days: 1440 };

function splitOffset(total: number): { amount: number; unit: Unit } {
  if (total % 1440 === 0) return { amount: total / 1440, unit: "days" };
  if (total % 60 === 0) return { amount: total / 60, unit: "hours" };
  return { amount: total, unit: "minutes" };
}

export default function EventRemindersTab({ eventTypeId }: { eventTypeId: number }) {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const { data: reminders, isPending } = trpc.viewer.reminders.list.useQuery({ eventTypeId });

  const [amount, setAmount] = useState(1);
  const [unit, setUnit] = useState<Unit>("days");
  const [timing, setTiming] = useState<Timing>("BEFORE_START");
  const [recipient, setRecipient] = useState<Recipient>("ATTENDEES");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");

  const refresh = () => utils.viewer.reminders.list.invalidate({ eventTypeId });
  const onError = (error: { message: string }) => showToast(error.message, "error");

  const create = trpc.viewer.reminders.create.useMutation({
    onSuccess: async () => {
      showToast(t("reminder_added"), "success");
      setSubject("");
      setMessage("");
      await refresh();
    },
    onError,
  });
  const update = trpc.viewer.reminders.update.useMutation({ onSuccess: refresh, onError });
  const remove = trpc.viewer.reminders.delete.useMutation({
    onSuccess: async () => {
      showToast(t("reminder_removed"), "success");
      await refresh();
    },
    onError,
  });

  const unitOptions = (["minutes", "hours", "days"] as const).map((value) => ({
    value,
    label: t(`reminder_unit_${value}`),
  }));
  const timingOptions = [
    { value: "BEFORE_START" as const, label: t("before_event_starts") },
    { value: "AFTER_END" as const, label: t("after_event_ends") },
  ];
  const recipientOptions = [
    { value: "ATTENDEES" as const, label: t("reminder_to_attendees") },
    { value: "HOST" as const, label: t("reminder_to_host") },
    { value: "EVERYONE" as const, label: t("reminder_to_everyone") },
  ];

  const describe = (reminder: Reminder) => {
    const { amount: n, unit: u } = splitOffset(reminder.offsetMinutes);
    const when = reminder.timing === "BEFORE_START" ? t("before_event_starts") : t("after_event_ends");
    const who = recipientOptions.find((o) => o.value === reminder.recipient)?.label ?? "";
    return { title: `${n} ${t(`reminder_unit_${u}`)} ${when}`, who };
  };

  const offsetMinutes = Math.round(amount * UNIT_MINUTES[unit]);
  const offsetValid = Number.isFinite(offsetMinutes) && offsetMinutes >= 5 && offsetMinutes <= 43200;

  return (
    <div className="space-y-6">
      <section className="border-subtle rounded-lg border p-4 sm:p-6">
        <h2 className="text-emphasis text-base font-semibold">{t("reminders")}</h2>
        <p className="text-subtle mt-1 text-sm">{t("reminders_description")}</p>

        {isPending ? (
          <SkeletonText className="mt-4 h-12 w-full" />
        ) : reminders && reminders.length > 0 ? (
          <ul className="border-subtle divide-subtle mt-4 divide-y rounded-md border">
            {reminders.map((reminder) => {
              const { title, who } = describe(reminder);
              return (
                <li key={reminder.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-emphasis text-sm font-medium">{title}</p>
                    <p className="text-subtle truncate text-sm">
                      {who}
                      {reminder.subject ? ` · ${reminder.subject}` : ""}
                    </p>
                  </div>
                  <Switch
                    checked={reminder.enabled}
                    aria-label={t("enabled")}
                    disabled={update.isPending}
                    onCheckedChange={(enabled) =>
                      update.mutate({ eventTypeId, reminderId: reminder.id, enabled })
                    }
                  />
                  <Button
                    color="minimal"
                    variant="icon"
                    StartIcon="trash-2"
                    aria-label={t("delete")}
                    tooltip={t("delete")}
                    loading={remove.isPending && remove.variables?.reminderId === reminder.id}
                    onClick={() => remove.mutate({ eventTypeId, reminderId: reminder.id })}
                  />
                </li>
              );
            })}
          </ul>
        ) : (
          <p className="text-subtle mt-4 text-sm">{t("no_reminders_yet")}</p>
        )}
      </section>

      <section className="border-subtle rounded-lg border p-4 sm:p-6">
        <h2 className="text-emphasis text-base font-semibold">{t("add_reminder")}</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-[6rem_8rem_1fr]">
          <TextField
            type="number"
            label={t("when")}
            min={1}
            value={Number.isFinite(amount) ? amount : ""}
            onChange={(e) => setAmount(Number(e.target.value))}
          />
          <div className="sm:pt-6">
            <Select
              aria-label={t("unit")}
              options={unitOptions}
              value={unitOptions.find((o) => o.value === unit)}
              onChange={(option) => option && setUnit(option.value)}
            />
          </div>
          <div className="sm:pt-6">
            <Select
              aria-label={t("timing")}
              options={timingOptions}
              value={timingOptions.find((o) => o.value === timing)}
              onChange={(option) => option && setTiming(option.value)}
            />
          </div>
        </div>
        {!offsetValid && <p className="text-error mt-2 text-sm">{t("reminder_offset_range")}</p>}

        <div className="mt-4">
          <p className="text-emphasis mb-2 text-sm font-medium">{t("send_to")}</p>
          <Select
            aria-label={t("send_to")}
            options={recipientOptions}
            value={recipientOptions.find((o) => o.value === recipient)}
            onChange={(option) => option && setRecipient(option.value)}
          />
        </div>

        <div className="mt-4 space-y-4">
          <TextField
            label={t("subject_optional")}
            value={subject}
            maxLength={200}
            placeholder={
              timing === "BEFORE_START" ? t("reminder_default_subject") : t("follow_up_default_subject")
            }
            onChange={(e) => setSubject(e.target.value)}
          />
          <TextAreaField
            name="reminder-message"
            label={t("message_optional")}
            value={message}
            rows={3}
            maxLength={2000}
            onChange={(e) => setMessage(e.target.value)}
          />
          <p className="text-subtle text-xs">{t("reminder_placeholders_hint")}</p>
        </div>

        <Button
          className="mt-5"
          loading={create.isPending}
          disabled={!offsetValid}
          onClick={() =>
            create.mutate({
              eventTypeId,
              timing,
              offsetMinutes,
              recipient,
              subject: subject.trim() || null,
              message: message.trim() || null,
            })
          }>
          {t("add_reminder")}
        </Button>
      </section>
    </div>
  );
}
