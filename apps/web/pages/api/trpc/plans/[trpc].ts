import { createNextApiHandler } from "@calcom/trpc/server/createNextApiHandler";
import { plansRouter } from "@calcom/trpc/server/routers/viewer/plans/_router";

export default createNextApiHandler(plansRouter);
