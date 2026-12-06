import { z } from "zod";

const timing = z.enum(["BEFORE_START", "AFTER_END"]);
const recipient = z.enum(["ATTENDEES", "HOST", "EVERYONE"]);

export const ZListRemindersInput = z.object({ eventTypeId: z.number().int().positive() });

export const ZCreateReminderInput = z.object({
  eventTypeId: z.number().int().positive(),
  timing,
  offsetMinutes: z.number().int().min(5).max(43200),
  recipient,
  subject: z.string().max(200).nullable().optional(),
  message: z.string().max(2000).nullable().optional(),
  enabled: z.boolean().optional(),
});

export const ZUpdateReminderInput = ZCreateReminderInput.partial().extend({
  eventTypeId: z.number().int().positive(),
  reminderId: z.number().int().positive(),
});

export const ZDeleteReminderInput = z.object({
  eventTypeId: z.number().int().positive(),
  reminderId: z.number().int().positive(),
});
