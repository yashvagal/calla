"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Badge } from "@calcom/ui/components/badge";
import { Button } from "@calcom/ui/components/button";
import { TextField } from "@calcom/ui/components/form";
import { SkeletonText } from "@calcom/ui/components/skeleton";
import { showToast } from "@calcom/ui/components/toast";
import { useCallback, useEffect, useState } from "react";

type DomainStatus = "PENDING" | "ACTIVE" | "FAILED";

interface DomainView {
  hostname: string;
  status: DomainStatus;
  cnameTarget: string;
  problems: string[];
}

interface DomainResponse {
  enabled: boolean;
  // Missing on older servers; treat that as allowed.
  paid?: boolean;
  domain: DomainView | null;
  message?: string;
}

async function call(method: "GET" | "POST" | "DELETE", query = "", body?: unknown): Promise<DomainResponse> {
  const response = await fetch(`/api/custom-domain${query}`, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = (await response.json().catch(() => ({}))) as DomainResponse;
  if (!response.ok) throw new Error(data.message || "Something went wrong");
  return data;
}

const STATUS_TONE: Record<DomainStatus, "orange" | "green" | "red"> = {
  PENDING: "orange",
  ACTIVE: "green",
  FAILED: "red",
};

export default function CustomDomainView({ teamId }: { teamId?: number }) {
  const { t } = useLocale();
  const query = teamId ? `?teamId=${teamId}` : "";
  const [state, setState] = useState<DomainResponse | null>(null);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState<"add" | "check" | "remove" | null>(null);

  const run = useCallback(
    async (key: typeof busy, action: () => Promise<DomainResponse>) => {
      setBusy(key);
      try {
        setState(await action());
      } catch (error) {
        showToast(error instanceof Error ? error.message : t("something_went_wrong"), "error");
      } finally {
        setBusy(null);
      }
    },
    [t]
  );

  useEffect(() => {
    call("GET", query)
      .then(setState)
      .catch(() => setState({ enabled: false, domain: null }));
  }, [query]);

  if (!state) return <SkeletonText className="h-24 w-full" />;
  if (!state.enabled) return <p className="text-subtle text-sm">{t("custom_domain_unavailable")}</p>;

  const domain = state.domain;
  if (!domain && state.paid === false) {
    return (
      <div className="border-subtle rounded-lg border p-4 sm:p-6">
        <p className="text-default text-sm">{t("custom_domain_needs_plan")}</p>
        <Button className="mt-4" href="/settings/my-account/billing">
          {t("custom_domain_choose_plan")}
        </Button>
      </div>
    );
  }
  if (!domain) {
    return (
      <form
        className="border-subtle rounded-lg border p-4 sm:p-6"
        onSubmit={(event) => {
          event.preventDefault();
          run("add", () => call("POST", "", { hostname: input, ...(teamId ? { teamId } : {}) }));
        }}>
        <TextField
          name="custom-domain-hostname"
          label={t("custom_domain_hostname")}
          placeholder="book.yoursite.com"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          hint={t("custom_domain_hint")}
        />
        <Button className="mt-4" type="submit" loading={busy === "add"} disabled={!input.trim()}>
          {t("custom_domain_connect")}
        </Button>
      </form>
    );
  }

  return (
    <section className="border-subtle rounded-lg border p-4 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-emphasis break-all text-base font-semibold">{domain.hostname}</h2>
          <p className="text-subtle mt-1 text-sm">
            {domain.status === "ACTIVE"
              ? t("custom_domain_live")
              : domain.status === "FAILED"
                ? t("custom_domain_failed")
                : t("custom_domain_pending")}
          </p>
        </div>
        <Badge variant={STATUS_TONE[domain.status]}>
          {t(`custom_domain_status_${domain.status.toLowerCase()}`)}
        </Badge>
      </div>

      {domain.status !== "ACTIVE" ? (
        <div className="mt-5">
          <p className="text-default text-sm">{t("custom_domain_dns_instructions")}</p>
          <dl className="border-subtle mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-md border p-3 text-sm">
            <dt className="text-subtle">{t("custom_domain_record_type")}</dt>
            <dd className="text-emphasis font-mono">CNAME</dd>
            <dt className="text-subtle">{t("custom_domain_record_name")}</dt>
            <dd className="text-emphasis break-all font-mono">{domain.hostname}</dd>
            <dt className="text-subtle">{t("custom_domain_record_target")}</dt>
            <dd className="text-emphasis break-all font-mono">{domain.cnameTarget}</dd>
          </dl>
          <p className="text-subtle mt-2 text-xs">{t("custom_domain_dns_wait")}</p>
          {domain.problems.length > 0 ? (
            <ul className="text-subtle mt-3 list-disc space-y-1 pl-5 text-xs">
              {domain.problems.map((problem) => (
                <li key={problem}>{problem}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : (
        <p className="mt-5 text-sm">
          <a
            className="text-emphasis underline"
            href={`https://${domain.hostname}`}
            target="_blank"
            rel="noreferrer">
            https://{domain.hostname}
          </a>
        </p>
      )}

      <div className="mt-5 flex flex-wrap gap-3">
        <Button
          color="secondary"
          loading={busy === "check"}
          onClick={() => run("check", () => call("GET", `${query ? `${query}&` : "?"}check=1`))}>
          {t("custom_domain_check")}
        </Button>
        <Button
          color="destructive"
          loading={busy === "remove"}
          onClick={() => {
            if (!window.confirm(t("custom_domain_remove_confirm", { hostname: domain.hostname }))) return;
            run("remove", () => call("DELETE", query));
          }}>
          {t("custom_domain_remove")}
        </Button>
      </div>
    </section>
  );
}
