"use client";

import { Dialog } from "@calcom/features/components/controlled-dialog";
import { WEBAPP_URL } from "@calcom/lib/constants";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { ConfirmationDialogContent } from "@calcom/ui/components/dialog";
import { TextField } from "@calcom/ui/components/form";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { showToast } from "@calcom/ui/components/toast";
import { useCallback, useEffect, useState } from "react";

type Option = { id: string; label: string };
type Question =
  | { id: string; type: "select"; label: string; required: boolean; options: Option[] }
  | { id: string; type: "text"; label: string; required: boolean };
type Rule = { questionId: string; optionId: string; eventTypeId: number };
type Form = {
  id?: number;
  slug: string;
  title: string;
  description: string | null;
  questions: Question[];
  rules: Rule[];
  fallbackEventTypeId: number | null;
  active: boolean;
};
type EventTypeOption = { id: number; slug: string; title: string; length: number; hidden: boolean };
type ListResponse = {
  forms: (Form & { id: number })[];
  eventTypes: EventTypeOption[];
  teams: { id: number; name: string; slug: string | null }[];
  publicBase: string | null;
  message?: string;
};

const selectClass = "border-default bg-default text-default rounded-md border px-3 py-2 text-sm w-full";

function newId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function blankForm(): Form {
  return {
    slug: "start",
    title: "",
    description: null,
    questions: [
      {
        id: newId("q"),
        type: "select",
        label: "",
        required: true,
        options: [
          { id: newId("o"), label: "" },
          { id: newId("o"), label: "" },
        ],
      },
    ],
    rules: [],
    fallbackEventTypeId: null,
    active: true,
  };
}

async function request<T>(method: string, query: string, body?: unknown): Promise<T> {
  const response = await fetch(`/api/routing-forms${query}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new Error(data.message || "Something went wrong");
  return data;
}

export default function RoutingFormsView() {
  const { t } = useLocale();
  const [teamId, setTeamId] = useState<number | null>(null);
  const [data, setData] = useState<ListResponse | null>(null);
  const [editing, setEditing] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const query = (extra = "") => {
    const params = new URLSearchParams(extra);
    if (teamId) params.set("teamId", String(teamId));
    const text = params.toString();
    return text ? `?${text}` : "";
  };

  const load = useCallback(async () => {
    setData(await request<ListResponse>("GET", teamId ? `?teamId=${teamId}` : ""));
  }, [teamId]);

  useEffect(() => {
    load().catch((error) =>
      showToast(error instanceof Error ? error.message : t("something_went_wrong"), "error")
    );
  }, [load, t]);

  const save = async () => {
    if (!editing) return;
    setBusy(true);
    try {
      if (editing.id) await request("PUT", query(`id=${editing.id}`), editing);
      else await request("POST", query(), editing);
      showToast(t("routing_form_saved"), "success");
      setEditing(null);
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("something_went_wrong"), "error");
    } finally {
      setBusy(false);
    }
  };

  const remove = async (id: number) => {
    setDeletingId(null);
    try {
      await request("DELETE", query(`id=${id}`));
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : t("something_went_wrong"), "error");
    }
  };

  if (!data) return <SkeletonText className="h-24 w-full" />;

  const owners = data.teams.length > 0 && (
    <label className="text-default mb-4 mt-4 block text-sm">
      {t("routing_form_owner")}
      <select
        className={`${selectClass} mt-1`}
        value={teamId ?? ""}
        onChange={(event) => {
          setEditing(null);
          setTeamId(event.target.value ? Number(event.target.value) : null);
        }}>
        <option value="">{t("routing_form_owner_me")}</option>
        {data.teams.map((team) => (
          <option key={team.id} value={team.id}>
            {team.name}
          </option>
        ))}
      </select>
    </label>
  );

  if (editing) {
    return (
      <div>
        {owners}
        <FormEditor
          form={editing}
          eventTypes={data.eventTypes}
          publicBase={data.publicBase}
          onChange={setEditing}
          onCancel={() => setEditing(null)}
          onSave={save}
          busy={busy}
        />
      </div>
    );
  }

  return (
    <div>
      {owners}
      {data.eventTypes.length === 0 ? (
        <p className="text-subtle text-sm">{t("routing_form_no_event_types")}</p>
      ) : (
        <>
          <div className="border-subtle divide-subtle divide-y rounded-lg border">
            {data.forms.length === 0 && <p className="text-subtle p-4 text-sm">{t("routing_form_empty")}</p>}
            {data.forms.map((form) => {
              const link = data.publicBase ? `${WEBAPP_URL}${data.publicBase}/${form.slug}` : null;
              return (
                <div key={form.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="text-emphasis font-medium">
                      {form.title} {!form.active && <Badge variant="gray">{t("routing_form_off")}</Badge>}
                    </p>
                    {link && <p className="text-subtle truncate text-sm">{link}</p>}
                  </div>
                  <div className="flex gap-2">
                    {link && (
                      <Button
                        color="secondary"
                        size="sm"
                        onClick={() => {
                          navigator.clipboard?.writeText(link);
                          showToast(t("link_copied"), "success");
                        }}>
                        {t("routing_form_copy_link")}
                      </Button>
                    )}
                    <Button color="secondary" size="sm" onClick={() => setEditing(form)}>
                      {t("edit")}
                    </Button>
                    <Button color="destructive" size="sm" onClick={() => setDeletingId(form.id)}>
                      {t("delete")}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
          <Button className="mt-4" onClick={() => setEditing(blankForm())}>
            {t("routing_form_new")}
          </Button>
        </>
      )}
      <Dialog open={deletingId !== null} onOpenChange={(open) => !open && setDeletingId(null)}>
        <ConfirmationDialogContent
          variety="danger"
          title={t("routing_form_delete_title")}
          confirmBtnText={t("delete")}
          onConfirm={() => {
            if (deletingId !== null) void remove(deletingId);
          }}>
          {t("routing_form_delete_confirm")}
        </ConfirmationDialogContent>
      </Dialog>
    </div>
  );
}

function FormEditor({
  form,
  eventTypes,
  publicBase,
  onChange,
  onCancel,
  onSave,
  busy,
}: {
  form: Form;
  eventTypes: EventTypeOption[];
  publicBase: string | null;
  onChange: (form: Form) => void;
  onCancel: () => void;
  onSave: () => void;
  busy: boolean;
}) {
  const { t } = useLocale();
  const setQuestion = (index: number, question: Question) =>
    onChange({ ...form, questions: form.questions.map((q, i) => (i === index ? question : q)) });
  const ruleFor = (questionId: string, optionId: string) =>
    form.rules.find((rule) => rule.questionId === questionId && rule.optionId === optionId)?.eventTypeId ??
    "";
  const setRule = (questionId: string, optionId: string, value: string) => {
    const rest = form.rules.filter((rule) => !(rule.questionId === questionId && rule.optionId === optionId));
    onChange({
      ...form,
      rules: value ? [...rest, { questionId, optionId, eventTypeId: Number(value) }] : rest,
    });
  };
  const removeQuestion = (index: number) => {
    const removed = form.questions[index];
    onChange({
      ...form,
      questions: form.questions.filter((_, i) => i !== index),
      rules: form.rules.filter((rule) => rule.questionId !== removed.id),
    });
  };
  const eventTypeLabel = (type: EventTypeOption) =>
    `${type.title} (${type.length} min)${type.hidden ? ` · ${t("hidden")}` : ""}`;

  return (
    <div className="border-subtle space-y-5 rounded-lg border p-4 sm:p-6">
      <TextField
        name="routing-form-title"
        label={t("routing_form_title")}
        value={form.title}
        placeholder={t("routing_form_title_placeholder")}
        onChange={(event) => onChange({ ...form, title: event.target.value })}
      />
      <TextField
        name="routing-form-slug"
        label={t("routing_form_link")}
        addOnLeading={publicBase ? `${publicBase}/` : undefined}
        value={form.slug}
        onChange={(event) =>
          onChange({ ...form, slug: event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-") })
        }
      />
      <TextField
        name="routing-form-intro"
        label={t("routing_form_intro")}
        value={form.description ?? ""}
        onChange={(event) => onChange({ ...form, description: event.target.value || null })}
      />

      {form.questions.map((question, index) => (
        <div key={question.id} className="bg-subtle space-y-3 rounded-md p-4">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <TextField
                name={`question-${question.id}`}
                label={t("routing_form_question", { number: index + 1 })}
                value={question.label}
                onChange={(event) => setQuestion(index, { ...question, label: event.target.value })}
              />
            </div>
            <select
              aria-label={t("routing_form_answer_type")}
              className={`${selectClass} !w-auto`}
              value={question.type}
              onChange={(event) =>
                setQuestion(
                  index,
                  event.target.value === "text"
                    ? { id: question.id, type: "text", label: question.label, required: false }
                    : {
                        id: question.id,
                        type: "select",
                        label: question.label,
                        required: true,
                        options: [
                          { id: newId("o"), label: "" },
                          { id: newId("o"), label: "" },
                        ],
                      }
                )
              }>
              <option value="select">{t("routing_form_type_choice")}</option>
              <option value="text">{t("routing_form_type_text")}</option>
            </select>
          </div>
          {question.type === "select" &&
            question.options.map((option, optionIndex) => (
              <div key={option.id} className="grid gap-2 sm:grid-cols-2">
                <TextField
                  name={`answer-${option.id}`}
                  label={t("routing_form_answer", { number: optionIndex + 1 })}
                  value={option.label}
                  onChange={(event) =>
                    setQuestion(index, {
                      ...question,
                      options: question.options.map((o) =>
                        o.id === option.id ? { ...o, label: event.target.value } : o
                      ),
                    })
                  }
                />
                <label className="text-default text-sm">
                  {t("routing_form_send_to")}
                  <select
                    className={`${selectClass} mt-1`}
                    value={ruleFor(question.id, option.id)}
                    onChange={(event) => setRule(question.id, option.id, event.target.value)}>
                    <option value="">{t("routing_form_use_fallback")}</option>
                    {eventTypes.map((type) => (
                      <option key={type.id} value={type.id}>
                        {eventTypeLabel(type)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
            ))}
          <div className="flex flex-wrap gap-2">
            {question.type === "select" && question.options.length < 12 && (
              <Button
                color="minimal"
                size="sm"
                onClick={() =>
                  setQuestion(index, {
                    ...question,
                    options: [...question.options, { id: newId("o"), label: "" }],
                  })
                }>
                {t("routing_form_add_answer")}
              </Button>
            )}
            {form.questions.length > 1 && (
              <Button color="minimal" size="sm" onClick={() => removeQuestion(index)}>
                {t("routing_form_remove_question")}
              </Button>
            )}
          </div>
        </div>
      ))}
      {form.questions.length < 10 && (
        <Button
          color="secondary"
          size="sm"
          onClick={() =>
            onChange({
              ...form,
              questions: [...form.questions, { id: newId("q"), type: "text", label: "", required: false }],
            })
          }>
          {t("routing_form_add_question")}
        </Button>
      )}

      <label className="text-default block text-sm">
        {t("routing_form_fallback")}
        <select
          className={`${selectClass} mt-1`}
          value={form.fallbackEventTypeId ?? ""}
          onChange={(event) =>
            onChange({ ...form, fallbackEventTypeId: event.target.value ? Number(event.target.value) : null })
          }>
          <option value="">{t("routing_form_no_fallback")}</option>
          {eventTypes.map((type) => (
            <option key={type.id} value={type.id}>
              {eventTypeLabel(type)}
            </option>
          ))}
        </select>
      </label>
      <label className="text-default flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={form.active}
          onChange={(event) => onChange({ ...form, active: event.target.checked })}
        />
        {t("routing_form_active")}
      </label>

      <div className="flex justify-end gap-2">
        <Button color="secondary" onClick={onCancel}>
          {t("cancel")}
        </Button>
        <Button loading={busy} onClick={onSave}>
          {t("save")}
        </Button>
      </div>
    </div>
  );
}
