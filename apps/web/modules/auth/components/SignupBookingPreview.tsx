"use client";

import { APP_NAME } from "@calcom/lib/constants";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import classNames from "@calcom/ui/classNames";
import { Icon } from "@calcom/ui/components/icon";
import { buildPreviewMonth } from "../lib/signup-preview-calendar";

const PREVIEW_SLOTS: [number, number][] = [
  [9, 0],
  [9, 30],
  [10, 30],
  [11, 0],
  [13, 0],
  [14, 30],
  [16, 0],
];
const SUNDAY_REFERENCE = new Date(2026, 10, 1); // a Sunday, used only to name weekdays

export default function SignupBookingPreview() {
  const { t, i18n } = useLocale();
  // Loaded with ssr: false (see signup-view), so reading the visitor's clock here can't cause
  // a hydration mismatch.
  const month = buildPreviewMonth(new Date());
  const language = i18n.language;
  const monthLabel = new Intl.DateTimeFormat(language, { month: "long" }).format(
    new Date(month.year, month.month, 1)
  );
  const weekdayLabels = Array.from({ length: 7 }, (_, i) =>
    new Intl.DateTimeFormat(language, { weekday: "short" }).format(
      new Date(SUNDAY_REFERENCE.getFullYear(), SUNDAY_REFERENCE.getMonth(), SUNDAY_REFERENCE.getDate() + i)
    )
  );
  const timeFormat = new Intl.DateTimeFormat(language, { hour: "numeric", minute: "2-digit" });
  const slotLabels = PREVIEW_SLOTS.map(([hour, minute]) =>
    timeFormat.format(new Date(2026, 0, 1, hour, minute))
  );
  const selected = month.days.find((d) => d.selected);
  const selectedLabel = selected
    ? new Intl.DateTimeFormat(language, { weekday: "short", month: "short", day: "numeric" }).format(
        new Date(month.year, month.month, selected.day)
      )
    : "";

  return (
    <div
      role="img"
      aria-label={t("signup_preview_alt", { appName: APP_NAME })}
      className="flex overflow-hidden rounded-l-xl border border-subtle border-r-0 bg-default text-left">
      <div aria-hidden className="w-[44%] shrink-0 border-subtle border-r">
        <div className="p-5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emphasis font-semibold text-[10px] text-emphasis">
              MC
            </span>
            <span className="font-medium text-subtle text-xs">Maya Chen</span>
          </div>
          <p className="mt-3 font-cal text-emphasis text-lg leading-tight">{t("signup_preview_event")}</p>
          <ul className="mt-3 space-y-2 text-default text-xs">
            <li className="flex items-center gap-2">
              <Icon name="info" className="h-3.5 w-3.5 text-subtle" />
              {t("signup_preview_description")}
            </li>
            <li className="flex items-center gap-2">
              <Icon name="clock" className="h-3.5 w-3.5 text-subtle" />
              {t("signup_preview_length")}
            </li>
            <li className="flex items-center gap-2">
              <Icon name="video" className="h-3.5 w-3.5 text-subtle" />
              Google Meet
            </li>
            <li className="flex items-center gap-2">
              <Icon name="globe" className="h-3.5 w-3.5 text-subtle" />
              America/New_York
              <Icon name="chevron-down" className="h-3 w-3 text-subtle" />
            </li>
          </ul>
        </div>
        <div className="border-subtle border-t p-4">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-emphasis text-xs">{monthLabel}</span>
            <span className="flex gap-2 text-subtle">
              <Icon name="chevron-left" className="h-3.5 w-3.5" />
              <Icon name="chevron-right" className="h-3.5 w-3.5" />
            </span>
          </div>
          <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[9px] text-subtle uppercase">
            {weekdayLabels.map((label) => (
              <span key={label}>{label}</span>
            ))}
          </div>
          <div className="mt-1 grid grid-cols-7 gap-1 text-center text-[11px]">
            {Array.from({ length: month.leadingBlanks }, (_, i) => (
              <span key={`blank-${i}`} />
            ))}
            {month.days.map((d) => (
              <span
                key={d.day}
                className={classNames(
                  "flex h-6 items-center justify-center rounded-md",
                  d.selected
                    ? "bg-inverted font-semibold text-inverted"
                    : d.available
                      ? "bg-emphasis font-medium text-emphasis"
                      : "text-muted"
                )}>
                {d.day}
              </span>
            ))}
          </div>
        </div>
      </div>
      <div aria-hidden className="min-w-0 flex-1 bg-muted p-5">
        <p className="font-semibold text-emphasis text-xs">{selectedLabel}</p>
        <div className="mt-4 grid max-w-[220px] gap-2">
          {slotLabels.map((slot) => (
            <span
              key={slot}
              className="rounded-md border border-subtle bg-default py-2 text-center text-emphasis text-xs">
              {slot}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
