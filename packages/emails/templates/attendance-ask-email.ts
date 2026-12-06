import { EMAIL_FROM_NAME, WEBAPP_URL } from "@calcom/lib/constants";
import BaseEmail from "./_base-email";
import type { AttendanceEmailBase } from "./attendance-email-utils";
import { escapeHtml, formatMeetingTime } from "./attendance-email-utils";

export type AttendanceAskEmailInput = AttendanceEmailBase & {
  hostName: string;
  location: string | null;
  // Signed link to the confirm page, made by the caller (the token secret stays out of this package).
  confirmUrl: string;
};

export default class AttendanceAskEmail extends BaseEmail {
  constructor(private readonly input: AttendanceAskEmailInput) {
    super();
    this.name = "SEND_ATTENDANCE_ASK_EMAIL";
  }

  protected async getNodeMailerPayload(): Promise<Record<string, unknown>> {
    const { bookingUid, confirmUrl: confirm, eventTitle, hostName, location, recipientName } = this.input;
    const time = formatMeetingTime(this.input);
    const reschedule = `${WEBAPP_URL}/reschedule/${bookingUid}`;
    const cancel = `${WEBAPP_URL}/booking/${bookingUid}?cancel=true`;
    const withHost = hostName ? ` with ${hostName}` : "";

    const lines = [
      `Hi ${recipientName || "there"},`,
      `Are you still coming to ${eventTitle}${withHost}? One tap lets them know.`,
      `When: ${time}`,
      ...(location ? [`Where: ${location}`] : []),
    ];
    const paragraphs = lines.map((line) => `<p style="margin:0 0 12px">${escapeHtml(line)}</p>`).join("");
    const html = `<!doctype html><html><body style="margin:0;background:#f5f5f4;padding:24px;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1c1917;font-size:15px;line-height:1.5"><div style="max-width:520px;margin:0 auto;background:#fff;border:1px solid #e7e5e4;border-radius:12px;padding:28px">${paragraphs}<p style="margin:20px 0"><a href="${escapeHtml(confirm)}" style="display:inline-block;background:#1c1917;color:#fff;text-decoration:none;font-weight:600;padding:11px 20px;border-radius:8px">Yes, I'm coming</a></p><p style="margin:0;color:#57534e">Plans changed? <a href="${escapeHtml(reschedule)}" style="color:#1c1917;font-weight:600">Pick another time</a> or <a href="${escapeHtml(cancel)}" style="color:#1c1917;font-weight:600">cancel</a>.</p></div></body></html>`;

    return {
      from: `${EMAIL_FROM_NAME} <${this.getMailerOptions().from}>`,
      to: this.input.to,
      subject: `Still on for ${eventTitle}? ${time}`,
      html,
      text: `${lines.join("\n\n")}\n\nYes, I'm coming: ${confirm}\n\nPick another time: ${reschedule}\nCancel: ${cancel}`,
    };
  }
}
