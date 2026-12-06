// SPDX-License-Identifier: AGPL-3.0-only
// Funding alerts: topics the organization keeps watching for, kept by the GMS's own alerts service.
// OpenGrants is told about one only where it takes alerts (see OPENGRANTS_ALERTS).
import { useState, type FormEvent } from "react";
import { BellRing, Check } from "lucide-react";
import { useFullMutation, useFullQuery } from "../../api/applicantFullHooks.ts";
import { Loaded } from "../../components/applicant.tsx";
import { EmptyState, ErrorBanner, Field } from "../../components/ui.tsx";
import { formatDate } from "../../lib/format.ts";
import { t } from "./i18n.ts";

export function FundingAlerts() {
  const query = useFullQuery((api) => api.alerts(), []);
  const [text, setText] = useState("");
  const create = useFullMutation((api, q: string) => api.createAlert(q));
  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    if (await create.run(text.trim())) {
      setText("");
      query.reload();
    }
  };
  return (
    <div className="u-display-grid u-grid-template-columns-minmax-0-1-6fr-minmax-0-1fr u-gap-sp-5 u-align-items-start">
      <section className="card" aria-labelledby="alerts-h">
        <div className="card-h">
          <div>
            <h2 className="fs-xl" id="alerts-h">
              {t("fundingAlerts.alerts")}
            </h2>
            <p className="small muted">{t("fundingAlerts.topicsYourOrganizationKeepsWatchingFor")}</p>
          </div>
        </div>
        <Loaded query={query} label={t("fundingAlerts.loadingYourAlerts")}>
          {(alerts) =>
            alerts.length === 0 ? (
              <EmptyState icon={BellRing} title={t("fundingAlerts.noAlertsYet")}>
                {t("fundingAlerts.createOneForATopicYou")}
              </EmptyState>
            ) : (
              <ul>
                {alerts.map((a, i) => (
                  <li key={a.id} className={["row u-gap-sp-3 u-padding-14px-sp-5 u-flex-wrap-wrap", i ? "u-border-top-1px-solid-og-gray-100" : "u-border-top-0"].filter(Boolean).join(" ")}>
                    <BellRing className="ic u-color-og-teal-dark" aria-hidden="true" />
                    <div className="grow">
                      <div className="b">{a.query}</div>
                      {a.createdAt ? <div className="small muted">{t("fundingAlerts.watchingSince", { date: formatDate(a.createdAt) })}</div> : null}
                    </div>
                    <span className="bdg bdg-ok">
                      <Check className="ic" aria-hidden="true" />
                      {t("fundingAlerts.active")}
                    </span>
                  </li>
                ))}
              </ul>
            )
          }
        </Loaded>
      </section>
      <form className="card" onSubmit={onSubmit} aria-labelledby="new-alert-h">
        <div className="card-h">
          <h3 id="new-alert-h">{t("fundingAlerts.newAlert")}</h3>
        </div>
        <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
          <Field id="alert-query" label={t("fundingAlerts.watchFor")} help={t("fundingAlerts.forExampleRuralHealthNavigationHousing")}>
            <input id="alert-query" className="inp" value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          {create.error ? <ErrorBanner error={create.error} title={t("fundingAlerts.theAlertWasNotCreated")} /> : null}
          <button type="submit" className="btn btn-primary u-align-self-flex-start" disabled={!text.trim() || create.state === "saving"}>
            <BellRing className="ic" aria-hidden="true" />
            {t("fundingAlerts.createAlert")}
          </button>
        </div>
      </form>
    </div>
  );
}
