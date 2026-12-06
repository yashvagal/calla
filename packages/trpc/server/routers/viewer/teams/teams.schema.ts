import { z } from "zod";

const role = z.enum(["MEMBER", "ADMIN", "OWNER"]);
const teamId = z.number().int().positive();

export const ZTeamIdInput = z.object({ teamId });

export const ZCreateTeamInput = z.object({
  name: z.string().trim().min(1).max(60),
  slug: z.string().trim().max(60).optional(),
});

export const ZUpdateTeamInput = z.object({
  teamId,
  name: z.string().trim().min(1).max(60).optional(),
  slug: z.string().trim().min(1).max(60).optional(),
  bio: z.string().max(500).nullable().optional(),
  hideBookATeamMember: z.boolean().optional(),
  isPrivate: z.boolean().optional(),
});

export const ZAddMemberInput = z.object({ teamId, email: z.string().trim().email(), role });

export const ZChangeRoleInput = z.object({ teamId, memberId: z.number().int().positive(), role });

export const ZRemoveMemberInput = z.object({ teamId, memberId: z.number().int().positive() });
