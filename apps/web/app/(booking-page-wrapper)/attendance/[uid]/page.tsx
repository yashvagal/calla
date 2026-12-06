import { getAttendanceGuestService } from "@calcom/features/attendance-check/lib/getAttendanceCheckService";
import { getLocale } from "@calcom/features/auth/lib/getLocale";
import { buildLegacyRequest } from "@lib/buildLegacyCtx";
import type { PageProps } from "app/_types";
import { getTranslate } from "app/_utils";
import { cookies, headers } from "next/headers";

export const metadata = { robots: { index: false, follow: false } };

function formatTime(start: Date, end: Date, timeZone: string, locale: string) {
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone,
  }).format(start);
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone });
  return `${date}, ${time.format(start)} - ${time.format(end)} (${timeZone})`;
}

export default async function AttendancePage({ params, searchParams }: PageProps) {
  const { uid } = (await params) as { uid: string };
  const query = (await searchParams) as Record<string, string | string[] | undefined>;
  const token = typeof query.t === "string" ? query.t : "";
  const t = await getTranslate();
  const locale = (await getLocale(buildLegacyRequest(await headers(), await cookies()))) || "en";
  // Values are rendered as React text, so i18next must not HTML-escape them (a title like "Q&A").
  const raw = { interpolation: { escapeValue: false } };
  const view = await getAttendanceGuestService().view(uid, token);

  let heading: string;
  let body: string | null = null;
  if (view.state === "ask" || view.state === "confirmed") {
    heading =
      view.state === "confirmed"
        ? t("attendance_thanks", { name: view.hostName || t("attendance_the_host"), ...raw })
        : t("attendance_still_coming", { title: view.title, ...raw });
    body = formatTime(view.startTime, view.endTime, view.timeZone, locale);
  } else if (view.state === "cancelled") {
    heading = t("attendance_meeting_cancelled", { title: view.title, ...raw });
  } else if (view.state === "past") {
    heading = t("attendance_meeting_past", { title: view.title, ...raw });
  } else {
    heading = t("attendance_link_invalid");
  }

  return (
    <main className="bg-default flex min-h-screen items-center justify-center px-4">
      <div className="bg-default border-subtle w-full max-w-md rounded-xl border p-8 text-center">
        <h1 className="text-emphasis font-cal text-2xl">{heading}</h1>
        {body && <p className="text-default mt-3">{body}</p>}
        {view.state === "ask" && (
          <>
            <form action="/api/attendance/confirm" method="post" className="mt-6">
              <input type="hidden" name="uid" value={uid} />
              <input type="hidden" name="t" value={token} />
              <button
                type="submit"
                className="bg-brand-default text-brand hover:bg-brand-emphasis w-full rounded-lg px-4 py-3 font-semibold">
                {t("attendance_yes_coming")}
              </button>
            </form>
            <p className="text-subtle mt-5 text-sm">
              {t("attendance_plans_changed")}{" "}
              <a className="text-emphasis font-medium underline" href={`/reschedule/${uid}`}>
                {t("attendance_pick_another_time")}
              </a>{" "}
              {t("attendance_or")}{" "}
              <a className="text-emphasis font-medium underline" href={`/booking/${uid}?cancel=true`}>
                {t("attendance_cancel")}
              </a>
            </p>
          </>
        )}
        {view.state === "confirmed" && (
          <p className="text-subtle mt-5 text-sm">
            <a className="text-emphasis font-medium underline" href={`/booking/${uid}`}>
              {t("attendance_view_booking")}
            </a>
          </p>
        )}
      </div>
    </main>
  );
}
