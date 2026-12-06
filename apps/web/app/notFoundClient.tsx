"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Button } from "@calcom/ui/components/button";
import { Logo } from "@calcom/ui/components/logo";
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";

// Sign-up is off on this instance, so the upstream "username is still available, register it"
// prompt and the marketing links (docs, blog) would send visitors to pages that don't apply here.
export function NotFound(_props: { host: string }) {
  const { t } = useLocale();
  const pathname = usePathname() ?? "";
  const isBookingSuccessPage = pathname.startsWith("/booking");

  useLayoutEffect(() => {
    if (typeof window !== "undefined") {
      window.CalComPageStatus = "404";
    }
  }, []);

  return (
    <div
      className="flex min-h-screen flex-col items-center justify-center bg-subtle px-4 py-12 dark:bg-default"
      data-testid="404-page">
      <main className="flex w-full max-w-md flex-col items-center text-center">
        <div className="mb-10 flex justify-center">
          <Logo large />
        </div>
        <h1 className="font-cal text-3xl text-emphasis sm:text-4xl">
          {isBookingSuccessPage ? t("booking_not_found") : t("page_doesnt_exist")}
        </h1>
        <p className="mt-3 max-w-sm text-base text-subtle">{t("not_found_help")}</p>
        <Button color="primary" href="/" className="mt-8 justify-center">
          {t("go_back_home")}
        </Button>
      </main>
    </div>
  );
}
