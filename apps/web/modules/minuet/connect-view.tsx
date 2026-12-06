"use client";

import { useLocale } from "@calcom/lib/hooks/useLocale";
import { Button } from "@calcom/ui/components/button";
import { useState } from "react";

type Status = "idle" | "working" | "done" | "error";

export default function MinuetConnectView({ code, email }: { code: string; email: string }) {
  const { t } = useLocale();
  const [entered, setEntered] = useState(code);
  const [status, setStatus] = useState<Status>("idle");
  const [message, setMessage] = useState("");

  const approve = async () => {
    setStatus("working");
    const response = await fetch("/api/minuet/connect/approve", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code: entered }),
    }).catch(() => null);
    if (response?.ok) {
      setStatus("done");
      return;
    }
    const body = response ? await response.json().catch(() => ({})) : {};
    setMessage(typeof body.message === "string" ? body.message : t("minuet_connect_failed"));
    setStatus("error");
  };

  return (
    <div className="bg-muted flex min-h-screen items-center justify-center px-4">
      <div className="bg-default border-subtle w-full max-w-md rounded-2xl border p-8 shadow-sm">
        <h1 className="font-cal text-emphasis text-2xl">{t("minuet_connect_title")}</h1>
        {status === "done" ? (
          <p className="text-default mt-4 text-sm leading-6">{t("minuet_connect_done")}</p>
        ) : (
          <>
            <p className="text-default mt-3 text-sm leading-6">{t("minuet_connect_explainer", { email })}</p>
            <ul className="text-subtle mt-4 list-disc space-y-1 pl-5 text-sm">
              <li>{t("minuet_connect_reads")}</li>
              <li>{t("minuet_connect_no_changes")}</li>
              <li>{t("minuet_connect_revoke")}</li>
            </ul>
            <label className="text-emphasis mt-6 block text-sm font-medium" htmlFor="minuet-code">
              {t("minuet_connect_code_label")}
            </label>
            <input
              id="minuet-code"
              value={entered}
              onChange={(e) => setEntered(e.target.value.toUpperCase())}
              autoComplete="off"
              spellCheck={false}
              className="border-default bg-default text-emphasis mt-2 w-full rounded-md border px-3 py-2 font-mono text-lg tracking-[0.3em]"
            />
            {status === "error" && <p className="text-error mt-3 text-sm">{message}</p>}
            <Button
              className="mt-6 w-full justify-center"
              loading={status === "working"}
              disabled={entered.replace(/[^A-Za-z0-9]/g, "").length < 8}
              onClick={approve}>
              {t("minuet_connect_allow")}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
