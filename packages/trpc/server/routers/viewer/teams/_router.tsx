import authedProcedure from "../../../procedures/authedProcedure";
import { router } from "../../../trpc";
import {
  ZAddMemberInput,
  ZChangeRoleInput,
  ZCreateTeamInput,
  ZRemoveMemberInput,
  ZTeamIdInput,
  ZUpdateTeamInput,
} from "./teams.schema";

const service = async () => {
  const { TeamService } = await import("@calcom/features/teams/services/TeamService");
  return new TeamService();
};

export const teamsRouter = router({
  list: authedProcedure.query(async ({ ctx }) => (await service()).listForUser(ctx.user.id)),

  get: authedProcedure
    .input(ZTeamIdInput)
    .query(async ({ ctx, input }) => (await service()).getForMember(input.teamId, ctx.user.id)),

  create: authedProcedure
    .input(ZCreateTeamInput)
    .mutation(async ({ ctx, input }) => (await service()).create(ctx.user.id, input)),

  update: authedProcedure.input(ZUpdateTeamInput).mutation(async ({ ctx, input }) => {
    const { teamId, ...data } = input;
    return (await service()).update(teamId, ctx.user.id, data);
  }),

  delete: authedProcedure
    .input(ZTeamIdInput)
    .mutation(async ({ ctx, input }) => (await service()).delete(input.teamId, ctx.user.id)),

  addMember: authedProcedure.input(ZAddMemberInput).mutation(async ({ ctx, input }) => {
    const { teamId, ...data } = input;
    return (await service()).addMember(teamId, ctx.user.id, data);
  }),

  changeRole: authedProcedure.input(ZChangeRoleInput).mutation(async ({ ctx, input }) => {
    const { teamId, ...data } = input;
    return (await service()).changeRole(teamId, ctx.user.id, data);
  }),

  removeMember: authedProcedure
    .input(ZRemoveMemberInput)
    .mutation(async ({ ctx, input }) => (await service()).removeMember(input.teamId, ctx.user.id, input.memberId)),
});
