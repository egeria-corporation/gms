// SPDX-License-Identifier: AGPL-3.0-only
// How a stage is decided. A review stage keeps Run draw off, with the reason next to the button.
import { useState } from "react";
import { Dices } from "lucide-react";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import { ErrorBanner, Notice } from "../../components/ui.tsx";
import { t } from "./i18n.ts";

type Method = "review" | "lottery" | "review_then_lottery" | "lottery_then_review";

const METHODS: { value: Method; label: "selection.review" | "selection.lottery" | "selection.reviewThenLottery" | "selection.lotteryThenReview" }[] = [
  { value: "review", label: "selection.review" },
  { value: "lottery", label: "selection.lottery" },
  { value: "review_then_lottery", label: "selection.reviewThenLottery" },
  { value: "lottery_then_review", label: "selection.lotteryThenReview" },
];

export function SelectionPanel({ competitionId, stage }: { competitionId: string; stage: string }) {
  const rules = useApiQuery((api) => api.selectionRules(competitionId, stage), [competitionId, stage]);
  const save = useApiMutation((api, method: Method, slots: number, alternates: number) =>
    api.saveSelection(competitionId, { stage, selection: { method, ...(method === "review" ? {} : { slots, alternates }) } }),
  );
  const run = useApiMutation((api) => api.runSelectionDraw(competitionId, { stage }));
  const [method, setMethod] = useState<Method | null>(null);
  const [slots, setSlots] = useState("3");
  const [alternates, setAlternates] = useState("1");
  const chosen: Method = method ?? (METHODS.some((m) => m.value === rules.data?.method) ? (rules.data?.method as Method) : "review");
  const lottery = chosen !== "review";
  const held = !lottery;

  if (rules.status === "loading") {
    return (
      <section className="card" aria-busy="true" aria-labelledby="selection-heading">
        <h2 id="selection-heading">{t("selection.heading")}</h2>
      </section>
    );
  }
  if (rules.status === "error") return <ErrorBanner error={rules.error} onRetry={rules.reload} />;

  return (
    <section className="card" aria-labelledby="selection-heading">
      <h2 id="selection-heading" className="u-display-flex u-align-items-center u-gap-2">
        <Dices className="ic" aria-hidden="true" />
        {t("selection.heading")}
      </h2>
      <label className="field">
        <span>{t("selection.method")}</span>
        <select value={chosen} onChange={(e) => setMethod(e.target.value as Method)}>
          {METHODS.map((m) => (
            <option key={m.value} value={m.value}>{t(m.label)}</option>
          ))}
        </select>
      </label>
      {lottery && (
        <div className="u-display-flex u-gap-4 u-flex-wrap-wrap">
          <label className="field">
            <span>{t("selection.slots")}</span>
            <input inputMode="numeric" value={slots} onChange={(e) => setSlots(e.target.value)} />
          </label>
          <label className="field">
            <span>{t("selection.alternates")}</span>
            <input inputMode="numeric" value={alternates} onChange={(e) => setAlternates(e.target.value)} />
          </label>
        </div>
      )}
      <Notice tone="info" title={t("selection.weightsNote")} />
      <p id="selection-review-reason">{held ? t("selection.reviewReason") : t("selection.weightsNote")}</p>
      <div className="u-display-flex u-gap-2">
        <button
          type="button"
          className="btn btn-secondary"
          disabled={save.state === "saving" || rules.data?.locked === true}
          aria-describedby="selection-review-reason"
          onClick={() => {
            void save.run(chosen, Number(slots) || 0, Number(alternates) || 0);
          }}
        >
          {t("selection.save")}
        </button>
        <button
          type="button"
          className="btn btn-primary"
          disabled={held || run.state === "saving"}
          aria-describedby="selection-review-reason"
          onClick={() => {
            void run.run();
          }}
        >
          {t("selection.run")}
        </button>
      </div>
      {save.state === "saved" && <Notice tone="ok" title={t("selection.saved")} />}
      {run.state === "saved" && <Notice tone="ok" title={t("selection.drawn")} />}
      {save.error ? <ErrorBanner error={save.error} /> : null}
      {run.error ? <ErrorBanner error={run.error} /> : null}
    </section>
  );
}
