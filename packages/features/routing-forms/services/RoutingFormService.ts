import {
  type RoutingAnswers,
  type RoutingFormInput,
  type RoutingQuestion,
  type RoutingRule,
  routingAnswersSchema,
  routingFormInputSchema,
} from "@calcom/features/routing-forms/lib/routingFormSchemas";
import type {
  OwnerEventTypeDto,
  RoutingFormDto,
  RoutingFormOwner,
  RoutingFormPublicTarget,
  RoutingFormRepository,
} from "@calcom/features/routing-forms/repositories/RoutingFormRepository";
import { ErrorCode } from "@calcom/lib/errorCodes";
import { ErrorWithCode } from "@calcom/lib/errors";

type Repo = Pick<
  RoutingFormRepository,
  "findByOwner" | "findById" | "findPublic" | "create" | "update" | "delete" | "findEventTypes"
>;

export interface RoutingFormView {
  id: number;
  slug: string;
  title: string;
  description: string | null;
  questions: RoutingQuestion[];
  rules: RoutingRule[];
  fallbackEventTypeId: number | null;
  active: boolean;
  updatedAt: Date;
}

export interface PublicRoutingFormView {
  title: string;
  description: string | null;
  ownerName: string;
  questions: RoutingQuestion[];
}

const badRequest = (message: string) => new ErrorWithCode(ErrorCode.BadRequest, message);

function toView(form: RoutingFormDto): RoutingFormView {
  // Stored JSON was validated on write; parse again so a hand-edited row can't break the page.
  const parsed = routingFormInputSchema.safeParse({
    slug: form.slug,
    title: form.title,
    description: form.description,
    questions: form.questions,
    rules: form.rules,
    fallbackEventTypeId: form.fallbackEventTypeId,
    active: form.active,
  });
  return {
    id: form.id,
    slug: form.slug,
    title: form.title,
    description: form.description,
    questions: parsed.success ? parsed.data.questions : [],
    rules: parsed.success ? parsed.data.rules : [],
    fallbackEventTypeId: form.fallbackEventTypeId,
    active: parsed.success ? form.active : false,
    updatedAt: form.updatedAt,
  };
}

function isUniqueViolation(error: unknown) {
  return typeof error === "object" && error !== null && (error as { code?: string }).code === "P2002";
}

export class RoutingFormService {
  constructor(private readonly repo: Repo) {}

  async list(owner: RoutingFormOwner) {
    const [forms, eventTypes] = await Promise.all([
      this.repo.findByOwner(owner),
      this.repo.findEventTypes(owner),
    ]);
    return { forms: forms.map(toView), eventTypes };
  }

  async create(owner: RoutingFormOwner, raw: unknown) {
    const input = await this.validate(owner, raw);
    try {
      return toView(await this.repo.create(owner, input));
    } catch (error) {
      if (isUniqueViolation(error)) throw badRequest("You already have a form at that link");
      throw error;
    }
  }

  async update(owner: RoutingFormOwner, id: number, raw: unknown) {
    await this.requireOwned(owner, id);
    const input = await this.validate(owner, raw);
    try {
      return toView(await this.repo.update(id, input));
    } catch (error) {
      if (isUniqueViolation(error)) throw badRequest("You already have a form at that link");
      throw error;
    }
  }

  async delete(owner: RoutingFormOwner, id: number) {
    await this.requireOwned(owner, id);
    await this.repo.delete(id);
  }

  async getPublic(target: RoutingFormPublicTarget, slug: string): Promise<PublicRoutingFormView | null> {
    const form = await this.repo.findPublic(target, slug);
    if (!form) return null;
    const view = toView(form);
    if (!view.active) return null;
    return {
      title: view.title,
      description: view.description,
      ownerName: form.ownerName,
      questions: view.questions,
    };
  }

  // Returns the booking page to send the visitor to, with their answers carried into the notes so the
  // host sees them and the visitor isn't asked twice.
  async route(target: RoutingFormPublicTarget, slug: string, rawAnswers: unknown) {
    const form = await this.repo.findPublic(target, slug);
    const view = form ? toView(form) : null;
    if (!form || !view?.active) throw new ErrorWithCode(ErrorCode.NotFound, "This form isn't available");

    const parsedAnswers = routingAnswersSchema.safeParse(rawAnswers);
    if (!parsedAnswers.success) throw badRequest("Please check your answers");
    const answers = this.checkAnswers(view.questions, parsedAnswers.data);

    const owner: RoutingFormOwner = form.teamId ? { teamId: form.teamId } : { userId: form.userId as number };
    const eventTypes = new Map((await this.repo.findEventTypes(owner)).map((type) => [type.id, type]));
    const matched = view.rules.find((rule) => answers[rule.questionId] === rule.optionId);
    const destination = eventTypes.get(matched?.eventTypeId ?? view.fallbackEventTypeId ?? -1);
    if (!destination)
      throw badRequest("There's no meeting that fits those answers. Please contact the host.");

    const base = form.ownerTeamSlug
      ? `/team/${form.ownerTeamSlug}`
      : form.ownerUsername
        ? `/${form.ownerUsername}`
        : null;
    if (!base) throw new ErrorWithCode(ErrorCode.NotFound, "This form isn't available");
    const notes = view.questions
      .map((question) => {
        const answer = answers[question.id];
        if (!answer) return null;
        const shown =
          question.type === "select"
            ? (question.options.find((option) => option.id === answer)?.label ?? answer)
            : answer;
        // "What do you need? A demo" reads better than "What do you need?: A demo".
        const separator = /[?:]$/.test(question.label) ? " " : ": ";
        return `${question.label}${separator}${shown}`;
      })
      .filter(Boolean)
      .join("\n");
    const query = notes ? `?${new URLSearchParams({ notes }).toString()}` : "";
    return { redirectTo: `${base}/${destination.slug}${query}`, eventTypeId: destination.id };
  }

  private checkAnswers(questions: RoutingQuestion[], answers: RoutingAnswers) {
    const clean: RoutingAnswers = {};
    for (const question of questions) {
      const value = (answers[question.id] ?? "").trim();
      if (!value) {
        if (question.required) throw badRequest(`Please answer "${question.label}"`);
        continue;
      }
      if (question.type === "select" && !question.options.some((option) => option.id === value)) {
        throw badRequest(`Please pick an option for "${question.label}"`);
      }
      clean[question.id] = value;
    }
    return clean;
  }

  private async validate(owner: RoutingFormOwner, raw: unknown) {
    const parsed = routingFormInputSchema.safeParse(raw);
    if (!parsed.success) {
      throw badRequest(parsed.error.issues[0]?.message ?? "Please check the form");
    }
    const input: RoutingFormInput = parsed.data;

    const questionIds = new Set<string>();
    for (const question of input.questions) {
      if (questionIds.has(question.id)) throw badRequest("Two questions share an id");
      questionIds.add(question.id);
    }
    const ownTypes = new Set(
      (await this.repo.findEventTypes(owner)).map((type: OwnerEventTypeDto) => type.id)
    );
    for (const rule of input.rules) {
      const question = input.questions.find((q) => q.id === rule.questionId);
      if (!question || question.type !== "select" || !question.options.some((o) => o.id === rule.optionId)) {
        throw badRequest("A rule points at a question or answer that no longer exists");
      }
      if (!ownTypes.has(rule.eventTypeId)) throw badRequest("A rule points at a meeting type you don't own");
    }
    if (input.fallbackEventTypeId && !ownTypes.has(input.fallbackEventTypeId)) {
      throw badRequest("The fallback meeting type isn't yours");
    }
    if (input.rules.length === 0 && !input.fallbackEventTypeId) {
      throw badRequest("Add at least one rule or a fallback meeting type");
    }
    return {
      slug: input.slug,
      title: input.title,
      description: input.description ?? null,
      questions: input.questions,
      rules: input.rules,
      fallbackEventTypeId: input.fallbackEventTypeId ?? null,
      active: input.active,
    };
  }

  private async requireOwned(owner: RoutingFormOwner, id: number) {
    const form = await this.repo.findById(id);
    const owns = form && ("teamId" in owner ? form.teamId === owner.teamId : form.userId === owner.userId);
    if (!owns) throw new ErrorWithCode(ErrorCode.NotFound, "Form not found");
  }
}
