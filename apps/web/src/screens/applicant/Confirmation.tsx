// SPDX-License-Identifier: AGPL-3.0-only
// Shown right after a submission: what was sent, what was attached from Passport, what happens next.
import { Link, useParams } from "react-router";
import { Check, Mail } from "lucide-react";
import { toJourney, JourneyTimeline } from "../../components/JourneyTimeline.tsx";
import { Moment } from "../../components/Moment.tsx";
import type { ApplicantApi } from "../../api/applicant.ts";
import { useApplicantQuery } from "../../api/applicantHooks.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { accentOf, FunderChip, isNotFound, Loaded } from "../../components/applicant.tsx";
import { NotFound } from "../../components/NotFound.tsx";
import { ApplicantShell } from "../../components/shells.tsx";
import { LevelBadge, VerificationBadge } from "../../components/status.tsx";
import { Notice } from "../../components/ui.tsx";
import { formatDate } from "../../lib/format.ts";
import { t, useApplicantText } from "./i18n.ts";

const load = async (api: ApplicantApi, id: string) => {
  const [app, status, list] = await Promise.all([api.application(id), api.applicationStatus(id), api.applications()]);
  return { app, status, summary: list.find((a) => a.id === app.id) };
};

export default function Confirmation() {
  useApplicantText();
  const ws = useWorkspace("applicant");
  const base = `/w/${ws.handle}`;
  const { appId = "" } = useParams();
  const query = useApplicantQuery((api) => load(api, appId), [appId, ws.id]);
  if (query.status === "error" && isNotFound(query.error)) return <NotFound />;

  return (
    <>
      <title>{t("confirmation.pageTitle", { workspace: ws.name })}</title>
      <ApplicantShell active="Applications">
        <main className="main u-align-items-center">
          <div className="crumbs u-align-self-flex-start">
            <Link to={base}>{t("confirmation.dashboard")}</Link>
            <span>›</span>
            <Link to={`${base}/applications`}>{t("confirmation.applications")}</Link>
            <span>›</span>
            <span>{t("confirmation.submitted")}</span>
          </div>
          <Loaded query={query}>
            {({ app, status, summary }) =>
              !app.submittedAt ? (
                <Notice tone="info" title={t("confirmation.thisApplicationHasNotBeenSubmitted")}>
                  <Link to={`${base}/applications/${app.id}/edit`}>{t("confirmation.continueEditing")}</Link>
                </Notice>
              ) : (
                <div className="card u-width-100 u-max-width-760px u-padding-sp-10-sp-11 u-display-flex u-flex-direction-column u-gap-22px u-align-items-center u-text-align-center u-margin-top-sp-6">
                  <span className="u-width-sp-16 u-height-sp-16 u-r-full u-background-s-ok-bg text-ok u-display-inline-flex u-align-items-center u-justify-content-center">
                    <Check className="ic ic-xl" aria-hidden="true" />
                  </span>
                  <div className="u-display-flex u-flex-direction-column u-gap-sp-2 u-align-items-center">
                    <FunderChip name={summary?.funder.name} accent={accentOf(summary?.funder.brand)} />
                    <h1 className="fs-3xl">{summary?.funder.name ? t("confirmation.submittedTo", { funder: summary.funder.name }) : t("confirmation.submittedToTheFunder")}</h1>
                    <p className="muted">{[app.title, summary?.opportunity.title, summary?.stage.label].filter(Boolean).join(" · ")}</p>
                  </div>
                  <dl className="kv u-grid-template-columns-160px-minmax-0-1fr u-text-align-left u-width-100 u-max-width-520px fs-lg">
                    <dt>{t("confirmation.submitted")}</dt>
                    <dd>{formatDate(app.submittedAt)}</dd>
                    <dt>{t("confirmation.applicationId")}</dt>
                    <dd>
                      <span className="mono fs-md">
                        {app.id}
                      </span>
                    </dd>
                    {app.verificationLevel ? (
                      <>
                        <dt>{t("confirmation.attachedFromPassport")}</dt>
                        <dd className="row u-gap-sp-2 u-flex-wrap-wrap">
                          <LevelBadge level={app.verificationLevel} />
                          <span>{t("confirmation.attestationPayeeStatusBankNameAnd")}</span>
                        </dd>
                      </>
                    ) : (
                      <>
                        <dt>{t("confirmation.verification")}</dt>
                        <dd className="row u-gap-sp-2 u-flex-wrap-wrap">
                          <VerificationBadge verification={{ source: "self_declared", level: null }} />
                          <span>{t("confirmation.theFunderSeesTheDetailsYou")}</span>
                        </dd>
                      </>
                    )}
                    {app.eligibility && (
                      <>
                        <dt>{t("confirmation.eligibility")}</dt>
                        <dd>{app.eligibility.eligible === true ? t("confirmation.allRulesPass") : app.eligibility.eligible === false ? t("confirmation.aRuleDidNotPassThe") : t("confirmation.someRulesNeedAPersonTo")}</dd>
                      </>
                    )}
                  </dl>
                  <Moment
                    id={`submitted:${app.id}`}
                    openWhen
                    title={summary?.funder.name ? t("moment.withFunder", { funder: summary.funder.name }) : t("moment.withTheFunder")}
                    closeLabel={t("moment.close")}
                    nextLabel={t("confirmation.whatHappensNext")}
                    next={toJourney(status.stages, (closes) => t("applicationStatus.closesOn", { date: formatDate(closes) }))}
                  />
                  <div className="u-width-100 u-max-width-640px u-display-flex u-flex-direction-column u-gap-10px u-text-align-left">
                    <span className="eyebrow">{t("confirmation.whatHappensNext")}</span>
                    <JourneyTimeline stages={toJourney(status.stages, (closes) => t("applicationStatus.closesOn", { date: formatDate(closes) }))} />
                    <p className="small muted">{summary?.funder.name ? t("confirmation.nextSteps", { funder: summary.funder.name }) : t("confirmation.nextStepsTheFunder")}</p>
                  </div>
                  <div className="row u-gap-sp-3 u-margin-top-6px u-flex-wrap-wrap u-justify-content-center">
                    <Link to={`${base}/applications/${app.id}`} className="btn btn-primary btn-lg">
                      {t("confirmation.viewStatus")}
                    </Link>
                    <Link to={base} className="btn btn-secondary btn-lg">
                      {t("confirmation.backToDashboard")}
                    </Link>
                  </div>
                  <p className="notice u-justify-content-center">
                    <Mail className="ic" aria-hidden="true" />
                    {t("confirmation.anAcknowledgmentIsSentToYour")}
                  </p>
                </div>
              )
            }
          </Loaded>
        </main>
      </ApplicantShell>
    </>
  );
}
