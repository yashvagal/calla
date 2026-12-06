import { MembershipRole } from "@calcom/prisma/enums";
import { router } from "../../../trpc";
import { createEventPbacProcedure } from "../eventTypes/util";
import {
  ZCreateReminderInput,
  ZDeleteReminderInput,
  ZListRemindersInput,
  ZUpdateReminderInput,
} from "./reminders.schema";

const service = async () => {
  const { getReminderService } = await import("@calcom/features/reminders/lib/getReminderService");
  return getReminderService();
};

// createEventPbacProcedure checks the caller owns the event type, or holds a qualifying team role.
export const remindersRouter = router({
  list: createEventPbacProcedure("eventType.read", [
    MembershipRole.MEMBER,
    MembershipRole.ADMIN,
    MembershipRole.OWNER,
  ])
    .input(ZListRemindersInput)
    .query(async ({ input }) => (await service()).list(input.eventTypeId)),

  create: createEventPbacProcedure("eventType.update")
    .input(ZCreateReminderInput)
    .mutation(async ({ input }) => {
      const { eventTypeId, ...data } = input;
      return (await service()).create(eventTypeId, data);
    }),

  update: createEventPbacProcedure("eventType.update")
    .input(ZUpdateReminderInput)
    .mutation(async ({ input }) => {
      const { eventTypeId, reminderId, ...data } = input;
      return (await service()).update(eventTypeId, reminderId, data);
    }),

  delete: createEventPbacProcedure("eventType.update")
    .input(ZDeleteReminderInput)
    .mutation(async ({ input }) => (await service()).delete(input.eventTypeId, input.reminderId)),
});
