import EventReminderEmail from "@calcom/emails/templates/event-reminder-email";
import { EventTypeReminderRepository } from "@calcom/features/reminders/repositories/EventTypeReminderRepository";
import { ReminderService } from "@calcom/features/reminders/services/ReminderService";

export function getReminderService() {
  return new ReminderService(new EventTypeReminderRepository(), async (email) => {
    await new EventReminderEmail(email).sendEmail();
  });
}
