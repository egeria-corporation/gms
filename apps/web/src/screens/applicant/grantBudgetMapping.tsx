// SPDX-License-Identifier: AGPL-3.0-only
// Map categories: which of the grantee's own ledger accounts roll up to each of the funder's
// budget categories, so actuals can be reported the same way each period.
import { useEffect, useState } from "react";
import type { BudgetCategoryMapping } from "../../api/launch.ts";
import { useLaunchMutation, useLaunchQuery } from "../../api/launchHooks.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { ErrorBanner, SaveNote } from "../../components/ui.tsx";
import { applicantAccess } from "../../lib/roles.ts";
import { t } from "./i18n.ts";

export function BudgetMappingForm({ awardId, categories }: { awardId: string; categories: string[] }) {
  const saved = useLaunchQuery((api) => api.budgetMapping(awardId), [awardId]);
  const save = useLaunchMutation((api, mapping: BudgetCategoryMapping[]) => api.putBudgetMapping(awardId, mapping));
  const canWrite = applicantAccess(useWorkspace("applicant").member.role).awards;
  const [draft, setDraft] = useState<Record<string, string>>({});
  useEffect(() => {
    if (saved.status === "ready") setDraft(Object.fromEntries(saved.data.map((m) => [m.category, m.ownCategory])));
  }, [saved.status, saved.data]);
  if (categories.length === 0) return null;

  return (
    <form
      className="card-b u-border-top-1px-solid-line u-display-flex u-flex-direction-column u-gap-10px"

      onSubmit={async (e) => {
        e.preventDefault();
        const result = await save.run(categories.map((category) => ({ category, ownCategory: draft[category] ?? "" })));
        if (result) saved.set(result);
      }}
    >
      <div className="row u-justify-content-space-between">
        <h3>{t("grantBudgetMapping.mapCategories")}</h3>
        <span className="small muted">{t("grantBudgetMapping.yourLedgerAccountBudgetCategory")}</span>
      </div>
      {saved.status === "error" && <ErrorBanner error={saved.error} onRetry={saved.reload} />}
      {save.error !== null && <ErrorBanner error={save.error} />}
      <div className="kv u-grid-template-columns-8561b00d fs-md u-align-items-center">
        {categories.map((category) => {
          const id = `map-${awardId}-${category.replace(/[^a-z0-9]+/gi, "-")}`;
          return (
            <div className="u-display-contents" key={category}>
              <div>
                <label className="sr" htmlFor={id}>
                  {t("grantBudgetMapping.ledgerFor", { category })}
                </label>
                <input id={id} className="inp mono u-height-sp-9 fs-sm" value={draft[category] ?? ""} placeholder={t("grantBudgetMapping.eG6100SalariesWages")} readOnly={!canWrite} onChange={(e) => setDraft((d) => ({ ...d, [category]: e.target.value }))} />
              </div>
              <div className="muted u-text-align-center" aria-hidden="true">
                →
              </div>
              <div className="b">{category}</div>
            </div>
          );
        })}
      </div>
      {canWrite ? (
      <div className="row">
        <button type="submit" className="btn btn-sm btn-primary" disabled={save.state === "saving"}>
          {t("grantBudgetMapping.saveMapping")}
        </button>
        <SaveNote state={save.state} />
      </div>
      ) : (
        <p className="small muted">{t("access.cannotChangeAward")}</p>
      )}
      <span className="help">{t("grantBudgetMapping.keptWithThisGrantForYour")}</span>
    </form>
  );
}
