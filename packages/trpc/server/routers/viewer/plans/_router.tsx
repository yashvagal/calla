import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";

export const plansRouter = router({
  status: authedProcedure.query(async ({ ctx }) => {
    const [{ getPlanService, arePaymentsReady }, { TeamService }] = await Promise.all([
      import("@calcom/features/plans/lib/getPlanService"),
      import("@calcom/features/teams/services/TeamService"),
    ]);
    const plans = getPlanService();
    const personal = await plans.getState({ userId: ctx.user.id });
    if (!personal.billingEnabled) {
      return { billingEnabled: false as const, paymentsReady: false, personal, teams: [] };
    }
    const managedTeams = (await new TeamService().listForUser(ctx.user.id)).filter(
      (team) => team.role !== "MEMBER"
    );
    const teams = await Promise.all(
      managedTeams.map(async (team) => ({
        id: team.id,
        name: team.name,
        memberCount: team.memberCount,
        plan: await plans.getState({ teamId: team.id }),
      }))
    );
    return { billingEnabled: true as const, paymentsReady: arePaymentsReady(), personal, teams };
  }),
});
