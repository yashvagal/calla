import { describe, expect, it } from "vitest";
import EventReminderEmail, { fillPlaceholders } from "./event-reminder-email";

const base = {
  to: "guest@example.com",
  recipientName: "Guest <b>",
  timeZone: "America/New_York",
  locale: "en",
  subject: "",
  message: null,
  timing: "BEFORE_START" as const,
  eventTitle: "Intro call",
  hostName: "Yash",
  startTime: new Date("2026-11-24T15:00:00Z"),
  endTime: new Date("2026-11-24T15:30:00Z"),
  location: null,
  bookingUid: "abc",
};

type Payload = { subject: string; html: string; text: string; to: string };
const payload = (email: EventReminderEmail) =>
  (email as unknown as { getNodeMailerPayload: () => Promise<Payload> }).getNodeMailerPayload();

describe("EventReminderEmail", () => {
  it("fills only the known placeholders", () => {
    expect(fillPlaceholders("Hi {name}, {unknown} {event}", { name: "A", event: "B" })).toBe(
      "Hi A, {unknown} B"
    );
  });

  it("writes a default reminder subject in the guest's time zone and escapes their text", async () => {
    const result = await payload(new EventReminderEmail(base));
    expect(result.subject).toContain("Reminder: Intro call");
    expect(result.subject).toContain("10:00");
    expect(result.html).toContain("Guest &lt;b&gt;");
    expect(result.html).not.toContain("Guest <b>");
    expect(result.text).toContain("/booking/abc");
  });

  it("uses a custom subject on one line", async () => {
    const result = await payload(new EventReminderEmail({ ...base, subject: "See you {name}\nsoon" }));
    expect(result.subject).toBe("See you Guest <b> soon");
  });
});
