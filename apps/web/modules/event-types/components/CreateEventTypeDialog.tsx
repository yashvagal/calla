import process from "node:process";
import { Dialog } from "@calcom/features/components/controlled-dialog";
import CreateEventTypeForm from "@calcom/features/eventtypes/components/CreateEventTypeForm";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { useTypedQuery } from "@calcom/lib/hooks/useTypedQuery";
import type { EventType } from "@calcom/prisma/client";
import type { MembershipRole } from "@calcom/prisma/enums";
import { SchedulingType } from "@calcom/prisma/enums";
import { trpc } from "@calcom/trpc/react";
import { Button } from "@calcom/ui/components/button";
import { DialogClose, DialogContent, DialogFooter } from "@calcom/ui/components/dialog";
import { RadioAreaGroup } from "@calcom/ui/components/radio";
import { showToast } from "@calcom/ui/components/toast";
import { isValidPhoneNumber } from "libphonenumber-js/max";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { z } from "zod";
import { useCreateEventType } from "~/event-types/hooks/useCreateEventType";

const WEBSITE_URL = process.env.NEXT_PUBLIC_WEBSITE_URL ?? "";

// this describes the uniform data needed to create a new event type on Profile or Team
export interface EventTypeParent {
  teamId: number | null | undefined; // if undefined, then it's a profile
  membershipRole?: MembershipRole | null;
  name?: string | null;
  slug?: string | null;
  image?: string | null;
}

export interface ProfileOption {
  teamId: number | null | undefined;
  label: string | null;
  image: string;
  membershipRole: MembershipRole | null | undefined;
  slug: string | null;
  permissions: {
    canCreateEventType: boolean;
  };
}

const locationFormSchema = z.array(
  z.object({
    locationType: z.string(),
    locationAddress: z.string().optional(),
    displayLocationPublicly: z.boolean().optional(),
    locationPhoneNumber: z
      .string()
      .refine((val) => isValidPhoneNumber(val))
      .optional(),
    locationLink: z.string().url().optional(), // URL validates as new URL() - which requires HTTPS:// In the input field
  })
);

const querySchema = z.object({
  eventPage: z.string().optional(),
  teamId: z.union([z.string().transform((val) => +val), z.number()]).optional(),
  title: z.string().optional(),
  slug: z.string().optional(),
  length: z.union([z.string().transform((val) => +val), z.number()]).optional(),
  description: z.string().optional(),
  schedulingType: z.nativeEnum(SchedulingType).optional(),
  locations: z
    .string()
    .transform((jsonString) => locationFormSchema.parse(JSON.parse(jsonString)))
    .optional(),
});

const TEAM_SCHEDULING_OPTIONS = [
  { value: SchedulingType.ROUND_ROBIN, title: "round_robin", description: "round_robin_description" },
  { value: SchedulingType.COLLECTIVE, title: "collective", description: "collective_description" },
] as const;

function TeamSchedulingTypeField({
  value,
  onChange,
}: {
  value: SchedulingType;
  onChange: (value: SchedulingType) => void;
}) {
  const { t } = useLocale();
  return (
    <fieldset>
      <legend className="text-emphasis mb-2 text-sm font-medium">{t("assignment")}</legend>
      <RadioAreaGroup.Group
        value={value}
        onValueChange={(next) => onChange(next as SchedulingType)}
        className="grid gap-3 sm:grid-cols-2">
        {TEAM_SCHEDULING_OPTIONS.map((option) => (
          <RadioAreaGroup.Item key={option.value} value={option.value} className="h-full">
            <strong className="text-emphasis block text-sm font-semibold">{t(option.title)}</strong>
            <span className="text-subtle mt-1 block text-sm">{t(option.description)}</span>
          </RadioAreaGroup.Item>
        ))}
      </RadioAreaGroup.Group>
    </fieldset>
  );
}

export function CreateEventTypeDialog({ profileOptions }: { profileOptions: ProfileOption[] }) {
  const { t } = useLocale();
  const router = useRouter();
  const orgBranding = null;

  const {
    data: { teamId, eventPage: pageSlug },
  } = useTypedQuery(querySchema);

  const teamProfile = profileOptions.find((profile) => profile.teamId === teamId);

  const permissions = teamProfile?.permissions ?? { canCreateEventType: false };

  const onSuccessMutation = (eventType: EventType) => {
    router.replace(`/event-types/${eventType.id}${teamId ? "?tabName=team" : ""}`);
    showToast(
      t("event_type_created_successfully", {
        eventTypeTitle: eventType.title,
      }),
      "success"
    );
  };

  const onErrorMutation = (err: string) => {
    showToast(err, "error");
  };

  const SubmitButton = (isPending: boolean) => {
    return (
      <DialogFooter showDivider>
        <DialogClose />
        <Button type="submit" loading={isPending}>
          {t("continue")}
        </Button>
      </DialogFooter>
    );
  };

  const { form, createMutation, isManagedEventType } = useCreateEventType(onSuccessMutation, onErrorMutation);

  useEffect(() => {
    if (teamId && !form.getValues("schedulingType")) {
      form.setValue("schedulingType", SchedulingType.ROUND_ROBIN);
    }
  }, [teamId, form]);

  const urlPrefix = WEBSITE_URL;

  return (
    <Dialog
      name="new"
      clearQueryParamsOnClose={["eventPage", "type", "description", "title", "length", "slug", "locations"]}>
      <DialogContent
        type="creation"
        enableOverflow
        title={teamId ? t("add_new_team_event_type") : t("add_new_event_type")}
        description={t("new_event_type_to_book_description")}>
        <CreateEventTypeForm
          urlPrefix={urlPrefix}
          isPending={createMutation.isPending}
          form={form}
          isManagedEventType={isManagedEventType}
          handleSubmit={(values) => {
            createMutation.mutate(teamId ? { ...values, teamId } : values);
          }}
          SubmitButton={SubmitButton}
          pageSlug={pageSlug}
          extraFields={
            teamId ? (
              <TeamSchedulingTypeField
                value={form.watch("schedulingType") ?? SchedulingType.ROUND_ROBIN}
                onChange={(value) => form.setValue("schedulingType", value)}
              />
            ) : null
          }
        />
      </DialogContent>
    </Dialog>
  );
}
