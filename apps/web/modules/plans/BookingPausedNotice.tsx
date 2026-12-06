"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Icon } from "@calcom/ui/components/icon";

export function BookingPausedNotice({ name }: { name?: string | null }) {
  const { t } = useLocale();
  return (
    <main className="flex min-h-screen items-center justify-center bg-subtle px-4 py-12 dark:bg-default">
      <div className="w-full max-w-md rounded-xl border border-subtle bg-default p-8 text-center">
        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-subtle">
          <Icon name="calendar-x-2" className="h-5 w-5 text-emphasis" />
        </span>
        <h1 className="mt-4 font-cal text-emphasis text-xl">{t("booking_page_paused")}</h1>
        <p className="mt-2 text-sm text-subtle">
          {name ? t("booking_page_paused_named", { name }) : t("booking_page_paused_description")}
        </p>
      </div>
    </main>
  );
}
