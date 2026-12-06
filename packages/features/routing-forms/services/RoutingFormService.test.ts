import { describe, expect, it, vi } from "vitest";
import { RoutingFormService } from "./RoutingFormService";

const eventTypes = [
  { id: 10, slug: "intro", title: "Intro call", length: 15, hidden: false },
  { id: 11, slug: "demo", title: "Demo", length: 30, hidden: true },
];

const input = {
  slug: "start",
  title: "Where should we start?",
  description: "Two quick questions",
  questions: [
    {
      id: "need",
      type: "select",
      label: "What do you need?",
      required: true,
      options: [
        { id: "demo", label: "A demo" },
        { id: "chat", label: "Just to chat" },
      ],
    },
    { id: "company", type: "text", label: "Company", required: false },
  ],
  rules: [{ questionId: "need", optionId: "demo", eventTypeId: 11 }],
  fallbackEventTypeId: 10,
  active: true,
};

function stored(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    userId: 5,
    teamId: null,
    slug: input.slug,
    title: input.title,
    description: input.description,
    questions: input.questions,
    rules: input.rules,
    fallbackEventTypeId: 10,
    active: true,
    updatedAt: new Date("2026-12-04T00:00:00Z"),
    ...overrides,
  };
}

function publicForm(overrides: Record<string, unknown> = {}) {
  return {
    ...stored(overrides),
    ownerName: "Yash",
    ownerUsername: "yash",
    ownerTeamSlug: null,
    ...overrides,
  };
}

function setup(overrides: Record<string, unknown> = {}) {
  const repo = {
    findByOwner: vi.fn().mockResolvedValue([stored()]),
    findById: vi.fn().mockResolvedValue(stored()),
    findPublic: vi.fn().mockResolvedValue(publicForm()),
    create: vi.fn().mockImplementation(async (_owner, data) => stored(data)),
    update: vi.fn().mockImplementation(async (_id, data) => stored(data)),
    delete: vi.fn().mockResolvedValue(undefined),
    findEventTypes: vi.fn().mockResolvedValue(eventTypes),
    ...overrides,
  };
  return { repo, service: new RoutingFormService(repo as never) };
}

describe("RoutingFormService: editing", () => {
  it("creates a valid form for the owner", async () => {
    const { repo, service } = setup();
    await expect(service.create({ userId: 5 }, input)).resolves.toMatchObject({ slug: "start" });
    expect(repo.create).toHaveBeenCalledWith(
      { userId: 5 },
      expect.objectContaining({ fallbackEventTypeId: 10 })
    );
  });

  it("refuses a rule that sends people to someone else's meeting type", async () => {
    const { service } = setup();
    const bad = { ...input, rules: [{ questionId: "need", optionId: "demo", eventTypeId: 99 }] };
    await expect(service.create({ userId: 5 }, bad)).rejects.toThrow("meeting type you don't own");
  });

  it("refuses a rule on a missing answer or a text question", async () => {
    const { service } = setup();
    const missing = { ...input, rules: [{ questionId: "need", optionId: "nope", eventTypeId: 11 }] };
    const onText = { ...input, rules: [{ questionId: "company", optionId: "demo", eventTypeId: 11 }] };
    await expect(service.create({ userId: 5 }, missing)).rejects.toThrow("no longer exists");
    await expect(service.create({ userId: 5 }, onText)).rejects.toThrow("no longer exists");
  });

  it("needs a rule or a fallback so every visitor lands somewhere", async () => {
    const { service } = setup();
    await expect(
      service.create({ userId: 5 }, { ...input, rules: [], fallbackEventTypeId: null })
    ).rejects.toThrow("at least one rule or a fallback");
  });

  it("turns a taken link into a friendly error", async () => {
    const { service } = setup({ create: vi.fn().mockRejectedValue({ code: "P2002" }) });
    await expect(service.create({ userId: 5 }, input)).rejects.toThrow("already have a form at that link");
  });

  it("won't edit or delete a form owned by someone else", async () => {
    const { repo, service } = setup({ findById: vi.fn().mockResolvedValue(stored({ userId: 6 })) });
    await expect(service.update({ userId: 5 }, 1, input)).rejects.toThrow("Form not found");
    await expect(service.delete({ teamId: 2 }, 1)).rejects.toThrow("Form not found");
    expect(repo.update).not.toHaveBeenCalled();
    expect(repo.delete).not.toHaveBeenCalled();
  });
});

describe("RoutingFormService: visitors", () => {
  it("sends a matching answer to its meeting type with the answers in the notes", async () => {
    const { service } = setup();
    const result = await service.route({ username: "yash" }, "start", { need: "demo", company: "Acme" });
    expect(result.eventTypeId).toBe(11);
    const url = new URL(result.redirectTo, "https://calla.studiko.app");
    expect(url.pathname).toBe("/yash/demo");
    expect(url.searchParams.get("notes")).toBe("What do you need? A demo\nCompany: Acme");
  });

  it("uses the fallback when no rule matches", async () => {
    const { service } = setup();
    const result = await service.route({ username: "yash" }, "start", { need: "chat" });
    expect(result.redirectTo.startsWith("/yash/intro?")).toBe(true);
  });

  it("builds team booking links for team forms", async () => {
    const { service } = setup({
      findPublic: vi
        .fn()
        .mockResolvedValue(
          publicForm({ userId: null, teamId: 2, ownerUsername: null, ownerTeamSlug: "studiko" })
        ),
    });
    const result = await service.route({ teamSlug: "studiko" }, "start", { need: "demo" });
    expect(result.redirectTo.startsWith("/team/studiko/demo?")).toBe(true);
  });

  it("asks for required answers and rejects made-up options", async () => {
    const { service } = setup();
    await expect(service.route({ username: "yash" }, "start", {})).rejects.toThrow("Please answer");
    await expect(service.route({ username: "yash" }, "start", { need: "hack" })).rejects.toThrow(
      "Please pick an option"
    );
  });

  it("hides inactive forms", async () => {
    const { service } = setup({ findPublic: vi.fn().mockResolvedValue(publicForm({ active: false })) });
    await expect(service.getPublic({ username: "yash" }, "start")).resolves.toBeNull();
    await expect(service.route({ username: "yash" }, "start", { need: "demo" })).rejects.toThrow(
      "isn't available"
    );
  });

  it("says so when the matched meeting type was deleted", async () => {
    const { service } = setup({ findEventTypes: vi.fn().mockResolvedValue([]) });
    await expect(service.route({ username: "yash" }, "start", { need: "demo" })).rejects.toThrow(
      "no meeting that fits"
    );
  });

  it("shows visitors only what they need", async () => {
    const { service } = setup();
    const view = await service.getPublic({ username: "yash" }, "start");
    expect(view).toEqual({
      title: input.title,
      description: input.description,
      ownerName: "Yash",
      questions: input.questions,
    });
  });
});
