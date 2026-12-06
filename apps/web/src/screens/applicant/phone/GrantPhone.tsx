// SPDX-License-Identifier: AGPL-3.0-only
// A grant at phone width, as the 390px artboard draws it: a summary card, stacked amounts, a
// scrolling tab row, one card per tranche, the payment destination and the agreement. Same data as
// the desktop screen (../grant.tsx).
import { Link, useParams } from "react-router";
import { Award as AwardIcon, Download, Info, Landmark } from "lucide-react";
import { useWorkspace } from "../../../app/workspace.tsx";
import { accentOf, FunderChip, isNotFound } from "../../../components/applicant.tsx";
import { NotFound } from "../../../components/NotFound.tsx";
import { PhoneShell } from "../../../components/PhoneShell.tsx";
import { StatusBadge } from "../../../components/status.tsx";
import { EmptyState, ErrorBanner, Loading } from "../../../components/ui.tsx";
import { formatDate, formatMinor } from "../../../lib/format.ts";
import { AmendmentsCard, BudgetTable, conditionText, expectedText, HoldBanner, PayeeChip, periodOf, totals, useGrant, type GrantData } from "../grant.tsx";
import { GrantDocuments, GrantMessages } from "../grantExtras.tsx";
import { ShareAwardPanel } from "../../../components/ShareAwardPanel.tsx";
import { t, useApplicantText } from "../i18n.ts";

function Grant({ data, base, reload }: { data: GrantData; base: string; reload: () => void }) {
  const { award, schedule, requirements, payee } = data;
  const tot = totals(data);
  const period = periodOf(award.keyDates);
  const destination = payee.bankName && payee.last4 ? `${payee.bankName} •••• ${payee.last4}` : payee.status === "active" ? t("grant.verifiedDestinationOnFileInPassport") : t("grant.noVerifiedDestination");
  return (
    <>
      <div className="card u-padding-sp-4 u-display-flex u-flex-direction-column u-gap-10px">
        <FunderChip className="u-align-self-flex-start" name={award.funder.name} accent={accentOf(award.funder.brand)} />
        <h2 className="fs-2xl u-line-height-1-3">{award.title}</h2>
        <div className="row wrap u-gap-sp-2">
          <StatusBadge kind="award" status={award.status} large />
          {period && (
            <span className="small muted">
              {formatDate(period.start)} – {formatDate(period.end)}
            </span>
          )}
        </div>
      </div>

      <HoldBanner data={data} />

      <div className="u-display-flex u-flex-direction-column u-gap-sp-2">
        <div className="stat u-padding-14px-sp-4">
          <span className="stat-l">{t("grantPhone.awarded")}</span>
          <span className="stat-v fs-3xl">
            {formatMinor(tot.awarded, award.currency)}
          </span>
        </div>
        <div className="stat u-padding-14px-sp-4">
          <span className="stat-l">{t("grantPhone.received")}</span>
          <span className="stat-v fs-3xl">
            {formatMinor(tot.received, award.currency)}
          </span>
          <span className="stat-d">
            {t("grantPayments.tranchesSettled", { settled: tot.settledCount, total: schedule.length })}
          </span>
        </div>
        <div className="stat u-padding-14px-sp-4">
          <span className="stat-l">{t("grantPhone.remaining")}</span>
          <span className="stat-v fs-3xl">
            {formatMinor(tot.remaining, award.currency)}
          </span>
          <span className="stat-d">{t("grantPhone.releasedAsConditionsAreMet")}</span>
        </div>
      </div>

      <nav className="tabs tabrow u-scrollbar-width-none u-margin-0-16px u-padding-0-sp-4" aria-label={t("grantPhone.grantSections")}>
        <Link to={`${base}/grants/${award.id}/offer`} className="tab u-min-height-sp-11">
          {t("grantPhone.agreement")}
        </Link>
        <a href="#sched-h" className="tab on u-min-height-sp-11" aria-current="true">
          {t("grantPhone.payments")}
        </a>
        <Link to={`${base}/reports`} className="tab u-min-height-sp-11">
          {t("grantPhone.reports")}
        </Link>
        <a href="#budget-h" className="tab u-min-height-sp-11">
          {t("grantPhone.budget")}
        </a>
        <a href="#amendments" className="tab u-min-height-sp-11">
          {t("grantPhone.amendments")}
        </a>
      </nav>

      <section className="u-display-flex u-flex-direction-column u-gap-10px" aria-labelledby="sched-h">
        <h3 className="fs-lg" id="sched-h">
          {t("grantPhone.paymentSchedule")}
        </h3>
        {schedule.length === 0 && <p className="small muted">{award.funder.name ? t("grantPhone.noSchedule", { funder: award.funder.name }) : t("grantPhone.noScheduleYourFunder")}</p>}
        {schedule.map((x) => {
          const req = requirements.find((r) => r.releasesTrancheId === x.id);
          return (
            <div key={x.id} className="card u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-sp-2">
              <div className="row u-justify-content-space-between u-gap-sp-2">
                <span className="b fs-lg">
                  {t("dashboard.trancheOf", { seq: x.seq, total: schedule.length })}
                </span>
                <span className="b fs-xl u-font-variant-numeric-tabular-nums">
                  {formatMinor(x.amountMinor, x.currency)}
                </span>
              </div>
              <div className="small muted">{t("grantPhone.condition", { condition: conditionText(x, requirements).replace(/^(On|When) /, (m) => m.toLowerCase()) })}</div>
              <div className="row wrap u-gap-sp-2">
                <StatusBadge kind="tranche" status={x.status} {...(x.status === "held" ? { label: t("grantPayments.paused") } : {})} />
                <span className="small muted">
                  {expectedText(x, requirements)}
                  {x.bankName && x.last4 ? <span className="userback-block">{` · ${x.bankName} •••• ${x.last4}`}</span> : ""}
                  {req && x.status === "scheduled" ? (
                    <>
                      {" · "}
                      <Link to={`${base}/reports`}>{req.title.toLowerCase()}</Link>
                    </>
                  ) : null}
                </span>
              </div>
            </div>
          );
        })}
      </section>

      <section className="card" aria-labelledby="dest-h">
        <div className="card-h u-padding-14px-sp-4">
          <h3 className="fs-lg" id="dest-h">
            {t("grantPhone.paymentDestination")}
          </h3>
          <PayeeChip payee={payee} />
        </div>
        <div className="card-b u-padding-sp-3-sp-4-sp-4 u-display-flex u-flex-direction-column u-gap-10px">
          <div className="row u-gap-10px">
            <Landmark className="ic ic-md u-color-og-teal-dark" aria-hidden="true" />
            <div>
              <div className="b userback-block fs-lg">
                {destination}
              </div>
              <div className="small muted">{t("grantPhone.fromPassport")}</div>
            </div>
          </div>
          <div className="bnr bnr-info u-padding-10px-sp-3">
            <Info className="ic" aria-hidden="true" />
            <div className="d fs-sm u-margin-0">
              {t.rich("grantPhone.expecting", { link: (chunks) => <Link to={`${base}/organization`}>{chunks}</Link> })}
            </div>
          </div>
        </div>
      </section>

      {award.agreement && (
        <section className="card" aria-labelledby="agr-h">
          <div className="card-h u-padding-14px-sp-4">
            <h3 className="fs-lg" id="agr-h">
              {t("grantPhone.agreement")}
            </h3>
            <StatusBadge kind="agreement" status={award.agreement.status} />
          </div>
          <div className="card-b u-padding-sp-3-sp-4-sp-4 u-display-flex u-flex-direction-column u-gap-10px">
            <div className="small muted">
              {award.agreement.granteeSignedAt ? t("grantPhone.signedOn", { date: formatDate(award.agreement.granteeSignedAt) }) : t("grantPhone.notSignedYet")}
              {award.agreement.funderSignedAt ? ` · ${t("grantPhone.countersignedOn", { date: formatDate(award.agreement.funderSignedAt) })}` : ""}
            </div>
            <Link to={`${base}/grants/${award.id}/offer`} className="btn btn-secondary btn-lg btn-block">
              <Download className="ic" aria-hidden="true" />
              {award.agreement.status === "executed" ? t("grantPhone.openTheExecutedAgreement") : t("grantPhone.reviewTheAgreement")}
            </Link>
          </div>
        </section>
      )}

      <section className="card" aria-labelledby="budget-h">
        <div className="card-h u-padding-14px-sp-4">
          <h3 className="fs-lg" id="budget-h">
            {t("grantPhone.budget")}
          </h3>
        </div>
        <BudgetTable book={data.budget} compact />
      </section>

      <AmendmentsCard data={data} onSaved={reload} />
      <GrantDocuments award={award} base={base} />
      <GrantMessages award={award} />
      <ShareAwardPanel awardId={award.id} side="grantee" funderName={award.funder.name ?? undefined} />
    </>
  );
}

export default function GrantPhone() {
  useApplicantText();
  const ws = useWorkspace("applicant");
  const base = `/w/${ws.handle}`;
  const { awardId } = useParams();
  const query = useGrant(awardId, ws.id);
  if (query.status === "error" && isNotFound(query.error)) return <NotFound />;
  return (
    <>
      <title>{t("grantOffered.pageTitle", { workspace: ws.name })}</title>
      <PhoneShell title={t("grantPhone.awardedFunding")} active="Awarded funding">
        <main className="main u-flex-1">
          {query.status === "loading" && <Loading label={t("grantPhone.loadingTheGrant")} />}
          {query.status === "error" && <ErrorBanner error={query.error} onRetry={query.reload} />}
          {query.status === "ready" &&
            (query.data ? (
              <Grant data={query.data} base={base} reload={query.reload} />
            ) : (
              <EmptyState icon={AwardIcon} title={t("grantPhone.noGrantsYet")} actions={<Link to={`${base}/find`} className="btn btn-primary">{t("grantPhone.findFunding")}</Link>}>
                {t("grantPhone.whenAFunderMakesAnAward")}
              </EmptyState>
            ))}
        </main>
      </PhoneShell>
    </>
  );
}
