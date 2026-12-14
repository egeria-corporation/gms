// SPDX-License-Identifier: AGPL-3.0-only
// Who is on this application: a collaborator can edit, a named partner confirms, and a fiscal
// sponsor approves before the lead submits. The award still goes to the lead, or to the sponsor.
import { useState } from "react";
import { Check, CircleDashed, Users } from "lucide-react";
import { useParams } from "react-router";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import type { CoalitionPartner, PartnerStatus } from "../../api/coalition.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { ApplicantShell } from "../../components/shells.tsx";
import { ErrorBanner, Field, Loading, PageHeader } from "../../components/ui.tsx";
import { t, useApplicantText } from "./i18n.ts";

function partnerLabel(status: PartnerStatus): string {
  if (status === "confirmed") return t("coalition.confirmed");
  if (status === "declined") return t("coalition.declined");
  return t("coalition.notConfirmed");
}

function PartnerRow({ partner }: { partner: CoalitionPartner }) {
  const Icon = partner.status === "confirmed" ? Check : CircleDashed;
  return (
    <li className="row">
      <Icon className="ic" aria-hidden="true" />
      <span>{partner.name}</span>
      <span className="small muted">{partnerLabel(partner.status)}</span>
    </li>
  );
}

export default function Coalition() {
  useApplicantText();
  const { appId = "" } = useParams();
  const ws = useWorkspace("applicant");
  const query = useApiQuery((api) => api.coalition(appId), [ws.id, appId]);
  const save = useApiMutation((api, summary: string) => api.saveCoalitionSummary(appId, summary));
  const approve = useApiMutation((api) => api.approveCoalitionSponsor(appId));
  const [summary, setSummary] = useState("");
  const [saved, setSaved] = useState(false);
  const view = query.status === "ready" ? query.data : null;
  const approved = approve.state === "saved" || !!view?.sponsor?.approved;
  return (
    <ApplicantShell active="Applications">
      <main className="main">
        <PageHeader title={t("coalition.title")} meta={t("coalition.meta")} />
        {query.status === "loading" ? <Loading /> : null}
        {query.status === "error" ? <ErrorBanner error={query.error} /> : null}
        {view ? (
          <>
            {view.sponsor ? (
              <section className="card" aria-labelledby="sponsor-heading">
                <div className="card-h">
                  <h2 className="fs-xl" id="sponsor-heading">
                    {t("coalition.sponsored", { sponsor: view.sponsor.sponsorName })}
                  </h2>
                </div>
                <p className="row">
                  {approved ? <Check className="ic" aria-hidden="true" /> : <CircleDashed className="ic" aria-hidden="true" />}
                  <span>{approved ? t("coalition.approved") : t("coalition.waitingForSponsor")}</span>
                </p>
                {approved ? null : (
                  <button className="btn" type="button" onClick={() => void approve.run()}>
                    {t("coalition.approve")}
                  </button>
                )}
              </section>
            ) : null}
            <section className="card" aria-labelledby="partners-heading">
              <div className="card-h">
                <h2 className="fs-xl" id="partners-heading">
                  <Users className="ic" aria-hidden="true" /> {t("coalition.partners")}
                </h2>
              </div>
              <ul>
                {view.partners.map((partner) => (
                  <PartnerRow key={partner.name} partner={partner} />
                ))}
              </ul>
            </section>
            <section className="card" aria-labelledby="summary-heading">
              <h2 className="fs-xl" id="summary-heading">
                {t("coalition.summary")}
              </h2>
              <Field id="project-summary" label={t("coalition.summary")}>
                <textarea id="project-summary" className="input" rows={4} value={summary} onChange={(e) => setSummary(e.target.value)} />
              </Field>
              <button
                className="btn"
                type="button"
                onClick={() => {
                  void save.run(summary).then(() => setSaved(true));
                }}
              >
                {t("coalition.save")}
              </button>
              {saved ? <p className="small">{t("coalition.lastEditor", { name: t("coalition.you") })}</p> : null}
            </section>
          </>
        ) : null}
      </main>
    </ApplicantShell>
  );
}
