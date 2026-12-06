import { MembershipRepository } from "@calcom/features/membership/repositories/MembershipRepository";
import { MembershipRole } from "@calcom/prisma/enums";

// The upstream fine-grained permission engine is commercial and was stripped from this fork,
// leaving stubs that allowed every check. Every call site already names the roles that should
// pass when that engine is off ("fallbackRoles"), so this service enforces exactly those roles
// from accepted memberships. An org admin or owner also passes for teams inside their org.

export type PermissionCheckInput = {
  userId: number;
  teamId: number;
  permission: string;
  fallbackRoles?: MembershipRole[];
};

export type TeamIdsWithPermissionInput = {
  userId: number;
  permission: string;
  fallbackRoles?: MembershipRole[];
  orgId?: number;
};

const DEFAULT_ROLES: MembershipRole[] = [MembershipRole.ADMIN, MembershipRole.OWNER];
const ORG_ADMIN_ROLES: MembershipRole[] = [MembershipRole.ADMIN, MembershipRole.OWNER];

type MembershipLookup = Pick<
  MembershipRepository,
  "findAcceptedRoleWithParent" | "findAcceptedTeamIdsByUserIdAndRoles"
>;

export class PermissionCheckService {
  constructor(private readonly membershipRepository: MembershipLookup = new MembershipRepository()) {}

  async checkPermission({ userId, teamId, fallbackRoles = DEFAULT_ROLES }: PermissionCheckInput) {
    if (!userId || !teamId) return false;

    const { role, parentId } = await this.membershipRepository.findAcceptedRoleWithParent({ userId, teamId });
    if (role && fallbackRoles.includes(role)) return true;
    if (!parentId) return false;

    const parent = await this.membershipRepository.findAcceptedRoleWithParent({ userId, teamId: parentId });
    return !!parent.role && ORG_ADMIN_ROLES.includes(parent.role);
  }

  async hasPermission(input: PermissionCheckInput) {
    return this.checkPermission(input);
  }

  async getTeamIdsWithPermission({ userId, fallbackRoles = DEFAULT_ROLES }: TeamIdsWithPermissionInput) {
    if (!userId) return [];
    return this.membershipRepository.findAcceptedTeamIdsByUserIdAndRoles({ userId, roles: fallbackRoles });
  }
}
