// Mirrors the shapes AttendanceCheckService sends; kept here so emails don't import from features.
export type AttendanceEmailBase = {
  to: string;
  recipientName: string;
  timeZone: string;
  locale: string;
  eventTitle: string;
  startTime: Date;
  endTime: Date;
  bookingUid: string;
};

export const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export function formatMeetingTime({
  startTime,
  endTime,
  timeZone,
  locale,
}: Pick<AttendanceEmailBase, "startTime" | "endTime" | "timeZone" | "locale">) {
  const zone = timeZone || "UTC";
  const date = new Intl.DateTimeFormat(locale, {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: zone,
  }).format(startTime);
  const time = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone: zone });
  return `${date}, ${time.format(startTime)} - ${time.format(endTime)} (${zone})`;
}
