import { Provider as TooltipProvider } from "@radix-ui/react-tooltip";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { mutation, team } = vi.hoisted(() => {
  const mutation = () => ({ mutate: vi.fn(), isPending: false });
  const team = {
    team: {
      id: 7,
      name: "Studio",
      slug: "studio",
      bio: "We book calls",
      logoUrl: null,
      hideBookATeamMember: false,
      isPrivate: false,
    },
    viewerRole: "OWNER" as const,
    members: [
      {
        id: 1,
        name: "Yash",
        email: "y@example.com",
        username: "yash",
        avatarUrl: null,
        role: "OWNER",
        accepted: true,
      },
      {
        id: 2,
        name: "Jo",
        email: "j@example.com",
        username: "jo",
        avatarUrl: null,
        role: "MEMBER",
        accepted: true,
      },
    ],
  };
  return { mutation, team };
});

vi.mock("@calcom/trpc/react", () => ({
  trpc: {
    useUtils: () => ({
      viewer: { teams: { list: { invalidate: vi.fn() }, get: { invalidate: vi.fn() } } },
    }),
    viewer: {
      me: { get: { useQuery: () => ({ data: { id: 1 } }) } },
      teams: {
        list: {
          useQuery: () => ({
            data: [{ id: 7, name: "Studio", slug: "studio", logoUrl: null, memberCount: 2, role: "OWNER" }],
            isPending: false,
          }),
        },
        get: { useQuery: () => ({ data: team, isPending: false, error: null }) },
        create: { useMutation: mutation },
        update: { useMutation: mutation },
        delete: { useMutation: mutation },
        addMember: { useMutation: mutation },
        changeRole: { useMutation: mutation },
        removeMember: { useMutation: mutation },
      },
    },
  },
}));

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

import TeamView from "./team-view";
import TeamsListView from "./teams-list-view";

describe("team settings screens", () => {
  it("lists teams with a link to each and a create form", () => {
    render(<TeamsListView />);
    expect(screen.getByText("Studio").closest("a")?.getAttribute("href")).toBe("/settings/teams/7");
    expect(screen.getAllByText("create_team").length).toBeGreaterThan(0);
  });

  it("shows profile, members and the owner's danger zone", () => {
    render(
      <TooltipProvider>
        <TeamView teamId={7} />
      </TooltipProvider>
    );
    expect(screen.getByDisplayValue("Studio")).toBeTruthy();
    expect(screen.getByText("j@example.com")).toBeTruthy();
    expect(screen.getByText("add_team_member")).toBeTruthy();
    expect(screen.getAllByText("delete_team").length).toBeGreaterThan(0);
  });
});
