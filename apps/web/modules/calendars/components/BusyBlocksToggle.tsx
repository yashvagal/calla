import { useLocale } from "@calcom/lib/hooks/useLocale";
import { userMetadata } from "@calcom/prisma/zod-utils";
import { trpc } from "@calcom/trpc/react";
import { Switch } from "@calcom/ui/components/form";
import { showToast } from "@calcom/ui/components/toast";

export function BusyBlocksToggle() {
  const { t } = useLocale();
  const utils = trpc.useUtils();
  const me = trpc.viewer.me.get.useQuery();
  const parsed = userMetadata.safeParse(me.data?.metadata);
  const enabled = parsed.success && parsed.data?.busyBlocks === true;

  const mutation = trpc.viewer.me.updateProfile.useMutation({
    onSuccess: () => showToast(t("settings_updated_successfully"), "success"),
    onError: () => showToast(t("error_updating_settings"), "error"),
    onSettled: () => utils.viewer.me.invalidate(),
  });

  return (
    <div className="border-subtle flex items-start justify-between gap-4 border-t p-6">
      <div>
        <h4 className="text-emphasis text-sm font-semibold leading-5">{t("busy_blocks_title")}</h4>
        <p className="text-default mt-1 text-sm leading-tight">{t("busy_blocks_description")}</p>
      </div>
      <Switch
        checked={enabled}
        disabled={!me.data || mutation.isPending}
        onCheckedChange={(checked) => mutation.mutate({ metadata: { busyBlocks: checked } })}
      />
    </div>
  );
}
