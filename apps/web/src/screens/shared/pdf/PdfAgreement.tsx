// SPDX-License-Identifier: AGPL-3.0-only
import { ShieldCheck } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function PdfAgreement() {
  return (
    <>
      <title>{t("pdfAgreement.pdfExecutedGrantAgreement")}</title>
      <div className="gms print u-width-816px u-min-height-100vh u-padding-sp-14-sp-18-sp-12 u-gap-14px">
        <div
          className="row u-justify-content-space-between fs-xs text-ink-500 u-letter-spacing-04em u-text-transform-uppercase u-fw-700 u-border-bottom-1px-solid-line u-padding-bottom-sp-2"

        >
          <span>{t("pdfAgreement.riverbendCommunityFoundationCommunityHealth")}</span>
          <span>{t("pdfAgreement.grantAgreementExecuted")}</span>
        </div>
        <div className="u-display-flex u-align-items-flex-start u-justify-content-space-between u-gap-sp-4 u-margin-top-sp-2">
          <div className="u-display-flex u-flex-direction-column u-gap-6px">
            <h1 className="fs-2xl">{t("pdfAgreement.grantAgreement")}</h1>
            <div className="fs-sm text-ink-500">
              {t("pdfAgreement.standardGrantAgreementV4Award")}
            </div>
          </div>
          <div className="u-border-2px-solid-s-ok-fg text-ok u-r-sm u-padding-sp-2-sp-3 u-font-family-font-display u-fw-700 fs-xs u-letter-spacing-06em u-text-transform-uppercase u-display-flex u-align-items-center u-gap-6px"
          >
            <ShieldCheck className="ic" aria-hidden="true" />
            {t("pdfAgreement.executedMay242027")}
          </div>
        </div>
        <div className="sec-h">{t("pdfAgreement.parties")}</div>
        <div className="u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-sp-4 fs-sm">
          <div>
            <div className="b text-ink-900">
              {t("pdfAgreement.funder")}
            </div>
            <div>{t("pdfAgreement.riverbendCommunityFoundation")}</div>
            <div className="muted">{t("pdfAgreement.n120RiverStreetRiverbendOr")}</div>
          </div>
          <div>
            <div className="b text-ink-900">
              {t("pdfAgreement.grantee")}
            </div>
            <div>{t("pdfAgreement.alderCreekFamilyServices501")}</div>
            <div className="muted">{t("pdfAgreement.n418MillRoadAlderCreek")}</div>
          </div>
        </div>
        <div className="sec-h">{t("pdfAgreement.award")}</div>
        <dl className="u-display-grid u-grid-template-columns-180px-minmax-0-1fr u-gap-sp-1-sp-4 fs-sm u-margin-0">
          <dt className="muted">{t("pdfAgreement.amount")}</dt>
          <dd className="b u-margin-0">
            {t("pdfAgreement.n150000OneHundredFifty")}
          </dd>
          <dt className="muted">{t("pdfAgreement.purpose")}</dt>
          <dd className="u-margin-0">
            {t("pdfAgreement.mobileHealthNavigationForRural")}
          </dd>
          <dt className="muted">{t("pdfAgreement.grantPeriod")}</dt>
          <dd className="u-margin-0">{t("pdfAgreement.july12027June30")}</dd>
          <dt className="muted">{t("pdfAgreement.program")}</dt>
          <dd className="u-margin-0">{t("pdfAgreement.communityHealth2027CommunityHealth")}</dd>
        </dl>
        <div className="sec-h">{t("pdfAgreement.paymentSchedule")}</div>
        <table className="tbl fs-xs">
          <thead>
            <tr>
              <th>#</th>
              <th className="num">{t("pdfAgreement.amount")}</th>
              <th>{t("pdfAgreement.condition")}</th>
              <th>{t("pdfAgreement.scheduled")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>1</td>
              <td className="num">$75,000</td>
              <td>{t("pdfAgreement.onExecutionOfThisAgreement")}</td>
              <td>{t("pdfAgreement.may242027")}</td>
            </tr>
            <tr>
              <td>2</td>
              <td className="num">$60,000</td>
              <td>{t("pdfAgreement.onAcceptanceOfTheInterim")}</td>
              <td>{t("pdfAgreement.reportDueDec152027")}</td>
            </tr>
            <tr>
              <td>3</td>
              <td className="num">$15,000</td>
              <td>{t("pdfAgreement.onAcceptanceOfTheFinal")}</td>
              <td>{t("pdfAgreement.reportDueJul152028")}</td>
            </tr>
          </tbody>
        </table>
        <p className="fs-xs text-ink-500">
          {t("pdfAgreement.paymentsAreMadeThroughOpengrants")}
        </p>
        <div className="sec-h">{t("pdfAgreement.reporting")}</div>
        <p className="fs-sm">
          {t.rich("pdfAgreement.interimProgressAndFinancialReport", { span: (chunks) => <span className="b">{chunks}</span>, span2: (chunks) => <span className="b">{chunks}</span> })}
        </p>
        <div className="sec-h">{t("pdfAgreement.terms")}</div>
        <div className="cl">
          <span className="n">1.</span>
          <span>
            {t.rich("pdfAgreement.useOfFundsTheGrantee", { span: (chunks) => <span className="b">{chunks}</span> })}
          </span>{" "}
          <span className="n">2.</span>
          <span>
            {t.rich("pdfAgreement.recordsTheGranteeKeepsFinancial", { span: (chunks) => <span className="b">{chunks}</span> })}
          </span>{" "}
          <span className="n">3.</span>
          <span>
            {t.rich("pdfAgreement.amendmentsChangesToScopeSchedule", { span: (chunks) => <span className="b">{chunks}</span> })}
          </span>{" "}
          <span className="n">4.</span>
          <span>
            {t.rich("pdfAgreement.terminationEitherPartyMayEnd", { span: (chunks) => <span className="b">{chunks}</span> })}
          </span>
        </div>
        <div className="sec-h">{t("pdfAgreement.signatures")}</div>
        <div className="sig">
          <div className="u-display-flex u-flex-direction-column u-gap-sp-1">
            <span className="sg">{t("pdfAgreement.mariaSantos")}</span>
            <span className="b">{t("pdfAgreement.mariaSantosExecutiveDirector")}</span>
            <span>{t("pdfAgreement.alderCreekFamilyServices")}</span>
            <span className="muted">{t("pdfAgreement.signedMay21202710")}</span>
            <span className="mono fs-xs">
              {t("pdfAgreement.docSha2564d7a02E93c")}
            </span>
          </div>
          <div className="u-display-flex u-flex-direction-column u-gap-sp-1">
            <span className="sg">{t("pdfAgreement.danaOrtiz")}</span>
            <span className="b">{t("pdfAgreement.danaOrtizProgramOfficer")}</span>
            <span>{t("pdfAgreement.riverbendCommunityFoundation")}</span>
            <span className="muted">{t("pdfAgreement.countersignedMay24202709")}</span>
            <span className="mono fs-xs">
              {t("pdfAgreement.docSha2564d7a02E93c")}
            </span>
          </div>
        </div>
        <p className="fs-xs text-ink-500">
          {t("pdfAgreement.eachSignatureWasCapturedBy")}
        </p>
        <div
          className="row u-justify-content-space-between u-margin-top-auto u-padding-top-sp-3 u-border-top-1px-solid-line fs-xs text-ink-500"

        >
          <span>{t("pdfAgreement.generatedByOpengrantsGmsExecuted")}</span>
          <span>{t("pdfAgreement.page1Of1")}</span>
        </div>
      </div>
    </>
  );
}
