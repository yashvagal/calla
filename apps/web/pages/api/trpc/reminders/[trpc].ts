import { createNextApiHandler } from "@calcom/trpc/server/createNextApiHandler";
import { remindersRouter } from "@calcom/trpc/server/routers/viewer/reminders/_router";

export default createNextApiHandler(remindersRouter);
