// SPDX-License-Identifier: AGPL-3.0-only
// Agent decline proposals, off the rows and in one card. A person approves or rejects them.
// The server treats the decision as final, so the toast does not offer an undo.
import { Link } from "react-router";
import { Bot } from "lucide-react";
import type { Approval, InboxApplication } from "../../api/funder.ts";
import { useApiQuery } from "../../api/hooks.ts";
import { explainResult } from "../../lib/eligibilityText.ts";
import { approvalTargets } from "./shared.tsx";
import { t } from "./i18n.ts";

export function ApplicationTriage({ approvals, base, deciding, onDecide }: { approvals: Approval[]; base: string; deciding: boolean; onDecide: (approval: Approval, approve: boolean) => void }) {
  const declines = [...new Map(approvals.filter((a) => a.tool === "decline_application").map((a) => [a.id, a])).values()];
  const ids = [...new Set(declines.flatMap((a) => approvalTargets(a.input)))];
  const evidence = useApiQuery(
    async (api) => {
      if (!ids.length) return [] as InboxApplication[];
      const found = await Promise.all(ids.map((id) => api.getApplication(id).catch(() => null)));
      return found.filter((a): a is InboxApplication => a !== null);
    },
    [ids.join(",")],
  );
  if (!declines.length) return null;
  const agent = declines[0]?.requestedBy.clientId ?? t("funderApplications.anAgent");
  const failed = (evidence.data ?? []).flatMap((a) => (a.eligibilityResults?.results ?? []).filter((r) => r.outcome === "fail"));
  const rule = failed[0];
  const rationale = declines.map((a) => (a.input as { rationale?: unknown }).rationale).find((r) => typeof r === "string");
  return (
    <section className="card triage-batch" aria-labelledby="triage-h">
      <div className="card-h">
        <h2 id="triage-h" className="fs-md grow">
          <Bot className="ic" aria-hidden="true" /> {t("funderApplications.triageProposes", { agent, count: ids.length })}
        </h2>
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
        <p>{t("funderApplications.aPersonDecides")}</p>
        {rule && (
          <dl className="kv">
            <dt>{t("approvalDetail.failedRule")}</dt>
            <dd>{rule.label}</dd>
            <dt>{t("funderApplications.answerItRead")}</dt>
            <dd>{explainResult(rule)}</dd>
          </dl>
        )}
        {typeof rationale === "string" && <p className="small">{rationale}</p>}
        <div className="row u-gap-sp-2">
          {declines.map((a) => (
            <span key={a.id} className="row u-gap-sp-2">
              <button type="button" className="btn btn-sm btn-primary" disabled={deciding} onClick={() => onDecide(a, true)}>
                {t("funderApplications.approve")}
              </button>
              <button type="button" className="btn btn-sm btn-danger" disabled={deciding} onClick={() => onDecide(a, false)}>
                {t("funderApplications.reject")}
              </button>
            </span>
          ))}
          <Link to={`${base}/approvals`} className="small b">
            {t("funderApplications.openTheApprovalRequest")}
          </Link>
        </div>
      </div>
    </section>
  );
}
