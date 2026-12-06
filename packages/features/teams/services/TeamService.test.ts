import { MembershipRole } from "@calcom/prisma/enums";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TeamService } from "./TeamService";

type Member = { userId: number; role: MembershipRole; accepted: boolean };

function makeRepo(members: Member[], takenSlugs: string[] = [], users: Record<string, number> = {}) {
  const state = { members: [...members] };
  return {
    state,
    findAcceptedByUserId: vi.fn(),
    findById: vi.fn(async () => ({
      id: 1,
      name: "Studio",
      slug: "studio",
      bio: null,
      logoUrl: null,
      hideBookATeamMember: false,
      isPrivate: false,
    })),
    findMembers: vi.fn(async () => []),
    findPublicBySlug: vi.fn(async () => null),
    findMember: vi.fn(async ({ userId }: { userId: number }) => {
      const m = state.members.find((x) => x.userId === userId);
      return m ? { role: m.role, accepted: m.accepted } : null;
    }),
    countOwners: vi.fn(
      async () => state.members.filter((m) => m.role === MembershipRole.OWNER && m.accepted).length
    ),
    isSlugTaken: vi.fn(async ({ slug }: { slug: string }) => takenSlugs.includes(slug)),
    createWithOwner: vi.fn(async (input: { name: string; slug: string; ownerId: number }) => input),
    update: vi.fn(async (input: unknown) => input),
    delete: vi.fn(async () => undefined),
    findUserIdByEmail: vi.fn(async ({ email }: { email: string }) => users[email] ?? null),
    upsertMember: vi.fn(async () => undefined),
    updateMemberRole: vi.fn(async () => undefined),
    removeMember: vi.fn(async () => undefined),
  };
}

const owner = { userId: 1, role: MembershipRole.OWNER, accepted: true };
const admin = { userId: 2, role: MembershipRole.ADMIN, accepted: true };
const member = { userId: 3, role: MembershipRole.MEMBER, accepted: true };

describe("TeamService", () => {
  let repo: ReturnType<typeof makeRepo>;
  let service: TeamService;

  beforeEach(() => {
    repo = makeRepo([owner, admin, member], ["studio"], { "new@example.com": 9, "member@example.com": 3 });
    service = new TeamService(repo);
  });

  it("creates a team with a free slug derived from the name", async () => {
    await service.create(1, { name: "Studio" });
    expect(repo.createWithOwner).toHaveBeenCalledWith({ name: "Studio", slug: "studio-2", ownerId: 1 });
  });

  it("rejects an explicit slug that is taken", async () => {
    await expect(service.create(1, { name: "X", slug: "studio" })).rejects.toThrow("already in use");
  });

  it("hides teams from non-members", async () => {
    await expect(service.getForMember(1, 42)).rejects.toThrow("Team not found");
  });

  it("stops members from editing the team", async () => {
    await expect(service.update(1, 3, { name: "Mine" })).rejects.toThrow("admins and owners");
  });

  it("lets only owners delete", async () => {
    await expect(service.delete(1, 2)).rejects.toThrow();
    await service.delete(1, 1);
    expect(repo.delete).toHaveBeenCalled();
  });

  it("adds an existing account and refuses unknown emails", async () => {
    await service.addMember(1, 2, { email: "new@example.com", role: "MEMBER" });
    expect(repo.upsertMember).toHaveBeenCalledWith({ teamId: 1, userId: 9, role: "MEMBER" });
    await expect(service.addMember(1, 2, { email: "ghost@example.com", role: "MEMBER" })).rejects.toThrow(
      "No account"
    );
    await expect(service.addMember(1, 2, { email: "member@example.com", role: "MEMBER" })).rejects.toThrow(
      "already on the team"
    );
  });

  it("stops admins from creating or demoting owners", async () => {
    await expect(service.addMember(1, 2, { email: "new@example.com", role: "OWNER" })).rejects.toThrow(
      "Only an owner"
    );
    await expect(service.changeRole(1, 2, { memberId: 1, role: "MEMBER" })).rejects.toThrow("Only an owner");
    await expect(service.removeMember(1, 2, 1)).rejects.toThrow("Only an owner");
  });

  it("never leaves a team without an owner", async () => {
    await expect(service.changeRole(1, 1, { memberId: 1, role: "ADMIN" })).rejects.toThrow(
      "at least one owner"
    );
    await expect(service.removeMember(1, 1, 1)).rejects.toThrow("at least one owner");
  });

  it("lets a member leave and an admin remove a member", async () => {
    await service.removeMember(1, 3, 3);
    await service.removeMember(1, 2, 3);
    expect(repo.removeMember).toHaveBeenCalledTimes(2);
  });

  it("stops a member from removing someone else", async () => {
    await expect(service.removeMember(1, 3, 2)).rejects.toThrow("admins and owners");
  });
});

describe("TeamService.getPublicPage", () => {
  const team = {
    id: 1,
    name: "Studio",
    slug: "studio",
    bio: null,
    logoUrl: null,
    isPrivate: false,
    hideBookATeamMember: false,
    eventTypes: [
      { id: 1, title: "Intro", slug: "intro", description: null, length: 30, schedulingType: "ROUND_ROBIN" },
      { id: 2, title: "Stray", slug: "stray", description: null, length: 15, schedulingType: null },
    ],
    members: [
      { user: { id: 1, name: "A", username: "a", avatarUrl: null } },
      { user: { id: 2, name: "B", username: null, avatarUrl: null } },
    ],
  };

  it("lists team event types and bookable members", async () => {
    const repo = makeRepo([]);
    repo.findPublicBySlug.mockResolvedValue(team as never);
    const page = await new TeamService(repo).getPublicPage("studio");
    expect(page?.eventTypes.map((e) => e.slug)).toEqual(["intro"]);
    expect(page?.members.map((m) => m.username)).toEqual(["a"]);
  });

  it("hides members on a private team", async () => {
    const repo = makeRepo([]);
    repo.findPublicBySlug.mockResolvedValue({ ...team, isPrivate: true } as never);
    const page = await new TeamService(repo).getPublicPage("studio");
    expect(page?.members).toEqual([]);
  });

  it("returns null for an unknown slug", async () => {
    await expect(new TeamService(makeRepo([])).getPublicPage("nope")).resolves.toBeNull();
  });
});
