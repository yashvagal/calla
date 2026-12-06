import { Provider as TooltipProvider } from "@radix-ui/react-tooltip";
import { render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { FormProvider, useForm } from "react-hook-form";
import { SchedulingType } from "@calcom/prisma/enums";
import type { FormValues } from "@calcom/features/eventtypes/lib/types";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next/navigation")>()),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/event-types/1",
  useSearchParams: () => new URLSearchParams(),
  useParams: () => ({}),
}));
vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

import EventTeamAssignmentTab from "./EventTeamAssignmentTab";

const members = [
  { id: 1, name: "Yash", email: "y@example.com", avatar: "", defaultScheduleId: null },
  { id: 2, name: "Jo", email: "j@example.com", avatar: "", defaultScheduleId: null },
];

function Harness({ defaults, children }: { defaults: Partial<FormValues>; children: ReactNode }) {
  const methods = useForm<FormValues>({ defaultValues: defaults as never });
  return (
    <TooltipProvider>
      <FormProvider {...methods}>{children}</FormProvider>
    </TooltipProvider>
  );
}

const renderTab = (defaults: Partial<FormValues>) =>
  render(
    <Harness defaults={defaults}>
      {/* biome-ignore lint/suspicious/noExplicitAny: test fixtures cover only the fields the tab reads */}
      <EventTeamAssignmentTab team={{ id: 7 } as any} teamMembers={members as any} />
    </Harness>
  );

describe("EventTeamAssignmentTab", () => {
  it("shows rotating and fixed host pickers for round robin", () => {
    renderTab({
      schedulingType: SchedulingType.ROUND_ROBIN,
      assignAllTeamMembers: false,
      hosts: [{ userId: 2, isFixed: false, priority: 2, weight: 100, groupId: null }],
    });
    expect(screen.getByText("round_robin_hosts")).toBeTruthy();
    expect(screen.getByText("fixed_hosts")).toBeTruthy();
    expect(screen.getAllByText("Jo").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("Yash")).toHaveLength(0);
  });

  it("shows one host list for collective and warns when empty", () => {
    renderTab({ schedulingType: SchedulingType.COLLECTIVE, assignAllTeamMembers: false, hosts: [] });
    expect(screen.getByText("hosts_who_attend_every_booking")).toBeTruthy();
    expect(screen.getByText("no_hosts_warning")).toBeTruthy();
  });
});
