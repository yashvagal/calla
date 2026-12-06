import { Provider as TooltipProvider } from "@radix-ui/react-tooltip";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const { createMutate } = vi.hoisted(() => ({ createMutate: vi.fn() }));

vi.mock("@calcom/lib/hooks/useLocale", () => ({
  useLocale: () => ({ t: (key: string) => key }),
}));

vi.mock("@calcom/trpc/react", () => {
  const mutation =
    (mutate = vi.fn()) =>
    () => ({ mutate, isPending: false, variables: undefined });
  return {
    trpc: {
      useUtils: () => ({ viewer: { reminders: { list: { invalidate: vi.fn() } } } }),
      viewer: {
        reminders: {
          list: {
            useQuery: () => ({
              isPending: false,
              data: [
                {
                  id: 1,
                  eventTypeId: 5,
                  timing: "BEFORE_START",
                  offsetMinutes: 1440,
                  recipient: "ATTENDEES",
                  subject: null,
                  message: null,
                  enabled: true,
                },
              ],
            }),
          },
          create: { useMutation: mutation(createMutate) },
          update: { useMutation: mutation() },
          delete: { useMutation: mutation() },
        },
      },
    },
  };
});

import EventRemindersTab from "./EventRemindersTab";

describe("EventRemindersTab", () => {
  it("lists existing reminders in plain words and adds a new one", () => {
    render(
      <TooltipProvider>
        <EventRemindersTab eventTypeId={5} />
      </TooltipProvider>
    );
    expect(screen.getByText("1 reminder_unit_days before_event_starts")).toBeTruthy();

    fireEvent.click(screen.getAllByText("add_reminder").find((el) => el.closest("button"))!);
    expect(createMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        eventTypeId: 5,
        offsetMinutes: 1440,
        timing: "BEFORE_START",
        recipient: "ATTENDEES",
      })
    );
  });
});
