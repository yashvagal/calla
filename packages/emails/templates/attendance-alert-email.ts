import { EMAIL_FROM_NAME, WEBAPP_URL } from "@calcom/lib/constants";
import BaseEmail from "./_base-email";
import type { AttendanceEmailBase } from "./attendance-email-utils";
import { escapeHtml, formatMeetingTime } from "./attendance-email-utils";

export type AttendanceAlertEmailInput = AttendanceEmailBase & { guestNames: string[] };

export default class AttendanceAlertEmail extends BaseEmail {
  constructor(private readonly input: AttendanceAlertEmailInput) {
    super();
    this.name = "SEND_ATTENDANCE_ALERT_EMAIL";
  }

  protected async getNodeMailerPayload(): Promise<Record<string, unknown>> {
    const { bookingUid, eventTitle, guestNames, recipientName } = this.input;
    const time = formatMeetingTime(this.input);
    const who = guestNames.join(", ") || "Your guest";
    const link = `${WEBAPP_URL}/booking/${bookingUid}`;

    const lines = [
      `Hi ${recipientName || "there"},`,
      `${who} hasn't confirmed ${eventTitle} yet. We asked about a day ahead and they haven't tapped "Yes, I'm coming".`,
      `When: ${time}`,
      "You may want to send a quick note, or plan for the time to free up.",
    ];
    const paragraphs = lines.map((line) => `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`).join("");
    const html = `<!doctype html><html><body style="margin:0;background:#f5f5f4;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917;font-size:15px;line-height:1.5"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:28px">${paragraphs}<p style="margin:20px 0 0"><a href="${escapeHtml(link)}" style="color:#1c1917;font-weight:600">Open the booking</a></p></div></body></html>`;

    return {
      from: `${EMAIL_FROM_NAME} <${this.getMailerOptions().from}>`,
      to: this.input.to,
      subject: `Not confirmed yet: ${eventTitle}, ${time}`,
      html,
      text: `${lines.join("\n\n")}\n\nOpen the booking: ${link}`,
    };
  }
}
