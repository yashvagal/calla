import { EMAIL_FROM_NAME, WEBAPP_URL } from "@calcom/lib/constants";
import BaseEmail from "./_base-email";

export type EventReminderEmailInput = {
  to: string;
  recipientName: string;
  timeZone: string;
  locale: string;
  subject: string;
  message: string | null;
  timing: "BEFORE_START" | "AFTER_END";
  eventTitle: string;
  hostName: string;
  startTime: Date;
  endTime: Date;
  location: string | null;
  bookingUid: string;
};

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

// Placeholders the event type owner can use in a custom subject or message.
export function fillPlaceholders(text: string, values: Record<string, string>) {
  return text.replace(/\{(name|event|time|host|link)\}/g, (_, key: string) => values[key] ?? "");
}

export default class EventReminderEmail extends BaseEmail {
  constructor(private readonly input: EventReminderEmailInput) {
    super();
    this.name = "SEND_EVENT_REMINDER_EMAIL";
  }

  private formattedTime() {
    const { startTime, endTime, timeZone, locale } = this.input;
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

  private values() {
    return {
      name: this.input.recipientName,
      event: this.input.eventTitle,
      time: this.formattedTime(),
      host: this.input.hostName,
      link: `${WEBAPP_URL}/booking/${this.input.bookingUid}`,
    };
  }

  private subject() {
    const values = this.values();
    if (this.input.subject) return fillPlaceholders(this.input.subject, values).replace(/\s+/g, " ").trim();
    return this.input.timing === "BEFORE_START"
      ? `Reminder: ${values.event} on ${values.time}`
      : `Thanks for meeting: ${values.event}`;
  }

  private lines() {
    const values = this.values();
    const intro =
      this.input.timing === "BEFORE_START"
        ? `This is a reminder about ${values.event}.`
        : `Thanks for joining ${values.event}.`;
    const lines = [`Hi ${values.name || "there"},`, intro];
    if (this.input.message) lines.push(fillPlaceholders(this.input.message, values));
    lines.push(`When: ${values.time}`);
    if (values.host) lines.push(`With: ${values.host}`);
    if (this.input.location) lines.push(`Where: ${this.input.location}`);
    return { lines, link: values.link };
  }

  protected async getNodeMailerPayload(): Promise<Record<string, unknown>> {
    const { lines, link } = this.lines();
    const paragraphs = lines
      .map((line) => `<p style="margin:0 0 12px;white-space:pre-line">${escapeHtml(line)}</p>`)
      .join("");
    const html = `<!doctype html><html><body style="margin:0;background:#f5f5f4;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917;font-size:15px;line-height:1.5"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:28px">${paragraphs}<p style="margin:20px 0 0"><a href="${escapeHtml(link)}" style="color:#1c1917;font-weight:600">View, reschedule or cancel</a></p></div></body></html>`;
    return {
      from: `${EMAIL_FROM_NAME} <${this.getMailerOptions().from}>`,
      to: this.input.to,
      subject: this.subject(),
      html,
      text: `${lines.join("\n\n")}\n\nView, reschedule or cancel: ${link}`,
    };
  }
}
