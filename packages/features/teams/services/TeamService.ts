import { TeamRepository } from "@calcom/features/teams/repositories/TeamRepository";
import { ErrorCode } from "@calcom/lib/errorCodes";
import { ErrorWithCode } from "@calcom/lib/errors";
import slugify from "@calcom/lib/slugify";
import { MembershipRole } from "@calcom/prisma/enums";

export type TeamRole = "MEMBER" | "ADMIN" | "OWNER";

const MANAGERS: MembershipRole[] = [MembershipRole.ADMIN, MembershipRole.OWNER];

type TeamRepo = Pick<
  TeamRepository,
  | "findAcceptedByUserId"
  | "findById"
  | "findPublicBySlug"
  | "findMembers"
  | "findMember"
  | "countOwners"
  | "isSlugTaken"
  | "createWithOwner"
  | "update"
  | "delete"
  | "findUserIdByEmail"
  | "upsertMember"
  | "updateMemberRole"
  | "removeMember"
>;

export class TeamService {
  constructor(private readonly repo: TeamRepo = new TeamRepository()) {}

  async listForUser(userId: number) {
    const memberships = await this.repo.findAcceptedByUserId({ userId });
    return memberships.map(({ role, team }) => ({
      id: team.id,
      name: team.name,
      slug: team.slug,
      logoUrl: team.logoUrl,
      memberCount: team._count.members,
      role: role as TeamRole,
    }));
  }

  async getForMember(teamId: number, userId: number) {
    const role = await this.requireRole(teamId, userId, [
      MembershipRole.MEMBER,
      MembershipRole.ADMIN,
      MembershipRole.OWNER,
    ]);
    const [team, members] = await Promise.all([
      this.repo.findById({ teamId }),
      this.repo.findMembers({ teamId }),
    ]);
    if (!team) throw new ErrorWithCode(ErrorCode.NotFound, "Team not found");
    return {
      team,
      viewerRole: role as TeamRole,
      members: members.map((m) => ({ ...m.user, role: m.role as TeamRole, accepted: m.accepted })),
    };
  }

  // Private teams keep their member list off the public page; team event types stay bookable.
  async getPublicPage(slug: string) {
    const team = await this.repo.findPublicBySlug({ slug });
    if (!team) return null;
    const showMembers = !team.isPrivate && !team.hideBookATeamMember;
    return {
      name: team.name,
      slug: team.slug,
      bio: team.bio,
      logoUrl: team.logoUrl,
      eventTypes: team.eventTypes.filter((eventType) => !!eventType.schedulingType),
      members: showMembers ? team.members.map((m) => m.user).filter((user) => !!user.username) : [],
    };
  }

  async create(userId: number, input: { name: string; slug?: string }) {
    const name = input.name.trim();
    if (!name) throw new ErrorWithCode(ErrorCode.BadRequest, "Give the team a name");
    let slug: string;
    if (input.slug) {
      slug = slugify(input.slug);
      if (!slug) throw new ErrorWithCode(ErrorCode.BadRequest, "Choose a link for the team");
      if (await this.repo.isSlugTaken({ slug })) {
        throw new ErrorWithCode(ErrorCode.BadRequest, `The link /team/${slug} is already in use`);
      }
    } else {
      slug = await this.availableSlug(name);
    }
    return this.repo.createWithOwner({ name, slug, ownerId: userId });
  }

  async update(
    teamId: number,
    userId: number,
    input: {
      name?: string;
      slug?: string;
      bio?: string | null;
      hideBookATeamMember?: boolean;
      isPrivate?: boolean;
    }
  ) {
    await this.requireRole(teamId, userId, MANAGERS);
    const data: Parameters<TeamRepo["update"]>[0]["data"] = {
      bio: input.bio,
      hideBookATeamMember: input.hideBookATeamMember,
      isPrivate: input.isPrivate,
    };
    if (input.name !== undefined) {
      const name = input.name.trim();
      if (!name) throw new ErrorWithCode(ErrorCode.BadRequest, "Give the team a name");
      data.name = name;
    }
    if (input.slug !== undefined) {
      const slug = slugify(input.slug);
      if (!slug) throw new ErrorWithCode(ErrorCode.BadRequest, "Choose a link for the team");
      if (await this.repo.isSlugTaken({ slug, excludeTeamId: teamId })) {
        throw new ErrorWithCode(ErrorCode.BadRequest, `The link /team/${slug} is already in use`);
      }
      data.slug = slug;
    }
    return this.repo.update({ teamId, data });
  }

  async delete(teamId: number, userId: number) {
    await this.requireRole(teamId, userId, [MembershipRole.OWNER]);
    await this.repo.delete({ teamId });
  }

  async addMember(teamId: number, userId: number, input: { email: string; role: TeamRole }) {
    const actorRole = await this.requireRole(teamId, userId, MANAGERS);
    if (input.role === "OWNER" && actorRole !== MembershipRole.OWNER) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Only an owner can add another owner");
    }
    const memberId = await this.repo.findUserIdByEmail({ email: input.email.trim() });
    if (!memberId) {
      throw new ErrorWithCode(
        ErrorCode.NotFound,
        "No account uses that email. Create the account in Settings > Admin > Users first."
      );
    }
    const existing = await this.repo.findMember({ teamId, userId: memberId });
    if (existing?.accepted)
      throw new ErrorWithCode(ErrorCode.BadRequest, "That person is already on the team");
    await this.repo.upsertMember({ teamId, userId: memberId, role: input.role });
  }

  async changeRole(teamId: number, userId: number, input: { memberId: number; role: TeamRole }) {
    const actorRole = await this.requireRole(teamId, userId, MANAGERS);
    const target = await this.repo.findMember({ teamId, userId: input.memberId });
    if (!target) throw new ErrorWithCode(ErrorCode.NotFound, "That person isn't on the team");
    const touchesOwner = input.role === "OWNER" || target.role === MembershipRole.OWNER;
    if (touchesOwner && actorRole !== MembershipRole.OWNER) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Only an owner can change an owner's role");
    }
    if (target.role === MembershipRole.OWNER && input.role !== "OWNER") {
      await this.ensureAnotherOwner(teamId);
    }
    await this.repo.updateMemberRole({ teamId, userId: input.memberId, role: input.role });
  }

  async removeMember(teamId: number, userId: number, memberId: number) {
    const target = await this.repo.findMember({ teamId, userId: memberId });
    if (!target) throw new ErrorWithCode(ErrorCode.NotFound, "That person isn't on the team");
    if (memberId !== userId) {
      const actorRole = await this.requireRole(teamId, userId, MANAGERS);
      if (target.role === MembershipRole.OWNER && actorRole !== MembershipRole.OWNER) {
        throw new ErrorWithCode(ErrorCode.Forbidden, "Only an owner can remove an owner");
      }
    }
    if (target.role === MembershipRole.OWNER) await this.ensureAnotherOwner(teamId);
    await this.repo.removeMember({ teamId, userId: memberId });
  }

  private async ensureAnotherOwner(teamId: number) {
    if ((await this.repo.countOwners({ teamId })) <= 1) {
      throw new ErrorWithCode(
        ErrorCode.BadRequest,
        "A team needs at least one owner. Make someone else an owner first, or delete the team."
      );
    }
  }

  private async availableSlug(source: string) {
    const base = slugify(source) || "team";
    let slug = base;
    for (let n = 2; await this.repo.isSlugTaken({ slug }); n++) {
      if (n > 50) throw new ErrorWithCode(ErrorCode.BadRequest, "Choose a different link for the team");
      slug = `${base}-${n}`;
    }
    return slug;
  }

  // Non-members get "not found" rather than "forbidden" so team ids can't be probed.
  private async requireRole(teamId: number, userId: number, roles: MembershipRole[]) {
    const membership = await this.repo.findMember({ teamId, userId });
    if (!membership?.accepted) throw new ErrorWithCode(ErrorCode.NotFound, "Team not found");
    if (!roles.includes(membership.role)) {
      throw new ErrorWithCode(ErrorCode.Forbidden, "Only team admins and owners can do that");
    }
    return membership.role;
  }
}
