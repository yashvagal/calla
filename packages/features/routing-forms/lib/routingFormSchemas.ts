import { z } from "zod";

export const MAX_QUESTIONS = 10;
export const MAX_OPTIONS = 12;
export const MAX_RULES = 50;

const id = z.string().regex(/^[a-z0-9-]{1,40}$/);
const label = z.string().trim().min(1).max(200);

export const routingQuestionSchema = z.discriminatedUnion("type", [
  z.object({
    id,
    type: z.literal("select"),
    label,
    required: z.boolean().default(true),
    options: z
      .array(z.object({ id, label: z.string().trim().min(1).max(100) }))
      .min(2)
      .max(MAX_OPTIONS),
  }),
  z.object({ id, type: z.literal("text"), label, required: z.boolean().default(false) }),
]);

// First matching rule wins. A rule only looks at one select question; text answers never route,
// they ride along into the booking notes.
export const routingRuleSchema = z.object({
  questionId: id,
  optionId: id,
  eventTypeId: z.number().int().positive(),
});

export const routingFormInputSchema = z.object({
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9][a-z0-9-]{0,48}$/, "Use letters, numbers and dashes"),
  title: z.string().trim().min(1).max(120),
  description: z.string().trim().max(500).nullish(),
  questions: z.array(routingQuestionSchema).min(1).max(MAX_QUESTIONS),
  rules: z.array(routingRuleSchema).max(MAX_RULES),
  fallbackEventTypeId: z.number().int().positive().nullish(),
  active: z.boolean().default(true),
});

export type RoutingQuestion = z.infer<typeof routingQuestionSchema>;
export type RoutingRule = z.infer<typeof routingRuleSchema>;
export type RoutingFormInput = z.infer<typeof routingFormInputSchema>;

// What a visitor sends: question id -> option id (select) or free text.
export const routingAnswersSchema = z.record(id, z.string().max(1000));
export type RoutingAnswers = z.infer<typeof routingAnswersSchema>;
