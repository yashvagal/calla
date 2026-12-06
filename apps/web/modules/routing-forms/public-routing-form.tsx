"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Button } from "@calcom/ui/components/button";
import { useState } from "react";

type Question =
  | { id: string; type: "select"; label: string; required: boolean; options: { id: string; label: string }[] }
  | { id: string; type: "text"; label: string; required: boolean };

export type PublicRoutingFormProps = {
  target: { username: string } | { teamSlug: string };
  slug: string;
  title: string;
  description: string | null;
  ownerName: string;
  questions: Question[];
};

export default function PublicRoutingForm({
  target,
  slug,
  title,
  description,
  ownerName,
  questions,
}: PublicRoutingFormProps) {
  const { t } = useLocale();
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/forms/route", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target, slug, answers }),
      });
      const data = (await response.json().catch(() => ({}))) as { redirectTo?: string; message?: string };
      if (!response.ok || !data.redirectTo) throw new Error(data.message || t("something_went_wrong"));
      window.location.assign(data.redirectTo);
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : t("something_went_wrong"));
      setBusy(false);
    }
  };

  return (
    <main className="bg-default flex min-h-screen items-start justify-center px-4 py-12 sm:items-center">
      <form
        onSubmit={submit}
        className="border-subtle bg-default w-full max-w-lg rounded-xl border p-6 sm:p-8">
        <p className="text-subtle text-sm">{ownerName}</p>
        <h1 className="font-cal text-emphasis mt-1 text-2xl">{title}</h1>
        {description && <p className="text-default mt-2">{description}</p>}
        <div className="mt-6 space-y-5">
          {questions.map((question) => (
            <fieldset key={question.id}>
              <legend className="text-emphasis mb-2 text-sm font-medium">
                {question.label}
                {!question.required && <span className="text-subtle font-normal"> ({t("optional")})</span>}
              </legend>
              {question.type === "select" ? (
                <div className="space-y-2">
                  {question.options.map((option) => (
                    <label
                      key={option.id}
                      className="border-subtle hover:bg-subtle has-[:checked]:border-emphasis flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2.5 text-sm">
                      <input
                        type="radio"
                        name={question.id}
                        value={option.id}
                        required={question.required}
                        checked={answers[question.id] === option.id}
                        onChange={() => setAnswers({ ...answers, [question.id]: option.id })}
                      />
                      <span className="text-default">{option.label}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <input
                  className="border-default bg-default text-default w-full rounded-md border px-3 py-2 text-sm"
                  required={question.required}
                  maxLength={1000}
                  value={answers[question.id] ?? ""}
                  onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })}
                />
              )}
            </fieldset>
          ))}
        </div>
        {error && (
          <p role="alert" className="text-error mt-4 text-sm">
            {error}
          </p>
        )}
        <Button type="submit" className="mt-6 w-full justify-center" loading={busy}>
          {t("routing_form_continue")}
        </Button>
      </form>
    </main>
  );
}
