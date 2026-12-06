// SPDX-License-Identifier: AGPL-3.0-only
import { CircleCheck } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function PdfCloseout() {
  return (
    <>
      <title>{t("pdfCloseout.pdfCloseoutSummary")}</title>
      <div className="gms print u-width-816px u-min-height-100vh u-padding-sp-14-sp-18-sp-12 u-gap-14px">
        <div
          className="row u-justify-content-space-between fs-xs text-ink-500 u-letter-spacing-04em u-text-transform-uppercase u-fw-700 u-border-bottom-1px-solid-line u-padding-bottom-sp-2"

        >
          <span>{t("pdfCloseout.riverbendCommunityFoundationCommunityHealth")}</span>
          <span>{t("pdfCloseout.closeoutSummary")}</span>
        </div>
        <div className="u-display-flex u-align-items-flex-start u-justify-content-space-between u-gap-sp-4 u-margin-top-sp-2">
          <div className="u-display-flex u-flex-direction-column u-gap-6px">
            <h1 className="fs-2xl">{t("pdfCloseout.closeoutSummary2")}</h1>
            <div className="fs-sm text-ink-500">{t("pdfCloseout.harborLightShelterShelterHealth")}</div>
          </div>
          <div className="u-border-2px-solid-ink-700 text-ink-700 u-r-sm u-padding-sp-2-sp-3 u-font-family-font-display u-fw-700 fs-xs u-letter-spacing-06em u-text-transform-uppercase u-display-flex u-align-items-center u-gap-6px"
          >
            <CircleCheck className="ic" aria-hidden="true" />
            {t("pdfCloseout.completedAug122027")}
          </div>
        </div>
        <div className="u-border-1px-solid-line u-r-sm u-padding-sp-3-14px u-display-grid u-grid-template-columns-repeat-3-minmax-0-1fr u-gap-6px-sp-6 fs-xs u-bg-hover"
        >
          <div>
            <span className="muted">{t("pdfCloseout.awarded")}</span> · <span className="b">$95,000</span>
          </div>
          <div>
            {t.rich("pdfCloseout.disbursed950003Of", { span: (chunks) => <span className="muted">{chunks}</span>, span2: (chunks) => <span className="b">{chunks}</span> })}
          </div>
          <div>
            <span className="muted">{t("pdfCloseout.returned")}</span> · $0
          </div>
          <div>
            {t.rich("pdfCloseout.grantPeriodJul12026", { span: (chunks) => <span className="muted">{chunks}</span> })}
          </div>
          <div>
            {t.rich("pdfCloseout.agreementAgr01hq221Executed", { span: (chunks) => <span className="muted">{chunks}</span> })}
          </div>
          <div>
            {t.rich("pdfCloseout.programOfficerDanaOrtiz", { span: (chunks) => <span className="muted">{chunks}</span> })}
          </div>
        </div>
        <div className="sec-h">{t("pdfCloseout.closeoutChecklist")}</div>
        <div className="u-display-flex u-flex-direction-column">
          <div className="ck-row">
            <CircleCheck className="ic" aria-hidden="true" />
            <div>
              <div className="b">{t("pdfCloseout.finalReportAccepted")}</div>
              <div className="muted">{t("pdfCloseout.submittedJul282027Accepted")}</div>
            </div>
            <span className="muted">{t("pdfCloseout.aug4")}</span>
          </div>
          <div className="ck-row">
            <CircleCheck className="ic" aria-hidden="true" />
            <div>
              <div className="b">{t("pdfCloseout.allTranchesSettledOrCancelled")}</div>
              <div className="muted">
                {t("pdfCloseout.n3Settled4750038")}
              </div>
            </div>
            <span className="muted">{t("pdfCloseout.aug6")}</span>
          </div>
          <div className="ck-row">
            <CircleCheck className="ic" aria-hidden="true" />
            <div>
              <div className="b">{t("pdfCloseout.budgetReconciled")}</div>
              <div className="muted">
                {t("pdfCloseout.actualsFromQuickbooksConfirmedBy")}
              </div>
            </div>
            <span className="muted">{t("pdfCloseout.aug10")}</span>
          </div>
          <div className="ck-row">
            <CircleCheck className="ic" aria-hidden="true" />
            <div>
              <div className="b">{t("pdfCloseout.documentsComplete")}</div>
              <div className="muted">{t("pdfCloseout.agreement3PaymentRecordsInterim")}</div>
            </div>
            <span className="muted">{t("pdfCloseout.aug12")}</span>
          </div>
          <div className="ck-row u-border-bottom-0">
            <CircleCheck className="ic" aria-hidden="true" />
            <div>
              <div className="b">{t("pdfCloseout.awardMarkedCompleted")}</div>
              <div className="muted">{t("pdfCloseout.byDanaOrtizMirroredTo")}</div>
            </div>
            <span className="muted">{t("pdfCloseout.aug12")}</span>
          </div>
        </div>
        <div className="sec-h">{t("pdfCloseout.budgetApprovedVsActual")}</div>
        <table className="tbl bud fs-xs">
          <thead>
            <tr>
              <th>{t("pdfCloseout.category")}</th>
              <th className="num">{t("pdfCloseout.approved")}</th>
              <th className="num">{t("pdfCloseout.actual")}</th>
              <th className="num">{t("pdfCloseout.variance")}</th>
              <th>{t("pdfCloseout.source")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{t("pdfCloseout.personnel")}</td>
              <td className="num">$62,000</td>
              <td className="num">$63,100</td>
              <td className="num var-neg">+$1,100</td>
              <td>{t("pdfCloseout.quickbooks")}</td>
            </tr>
            <tr>
              <td>{t("pdfCloseout.clinicSupplies")}</td>
              <td className="num">$18,000</td>
              <td className="num">$16,460</td>
              <td className="num var-pos">−$1,540</td>
              <td>{t("pdfCloseout.quickbooks")}</td>
            </tr>
            <tr>
              <td>{t("pdfCloseout.training")}</td>
              <td className="num">$6,000</td>
              <td className="num">$5,200</td>
              <td className="num var-pos">−$800</td>
              <td>{t("pdfCloseout.quickbooks")}</td>
            </tr>
            <tr>
              <td>{t("pdfCloseout.indirect10")}</td>
              <td className="num">$9,000</td>
              <td className="num">$9,000</td>
              <td className="num">$0</td>
              <td>{t("pdfCloseout.entered")}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>{t("pdfCloseout.total")}</td>
              <td className="num">$95,000</td>
              <td className="num">$93,760</td>
              <td className="num var-pos">−$1,240</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
        <div className="sec-h">{t("pdfCloseout.outcomesReported")}</div>
        <table className="tbl fs-xs">
          <thead>
            <tr>
              <th>{t("pdfCloseout.measure")}</th>
              <th className="num">{t("pdfCloseout.target")}</th>
              <th className="num">{t("pdfCloseout.reported")}</th>
              <th>{t("pdfCloseout.note")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{t("pdfCloseout.clinicHoursOfferedAtThe")}</td>
              <td className="num">520</td>
              <td className="num">548</td>
              <td>{t("pdfCloseout.twoEveningSessionsAddedIn")}</td>
            </tr>
            <tr>
              <td>{t("pdfCloseout.guestsSeenByAClinician")}</td>
              <td className="num">300</td>
              <td className="num">334</td>
              <td>{t("pdfCloseout.unduplicated")}</td>
            </tr>
            <tr>
              <td>{t("pdfCloseout.referralsCompletedWithin30Days")}</td>
              <td className="num">60%</td>
              <td className="num">66%</td>
              <td>{t("pdfCloseout.trackedWithPartnerClinic")}</td>
            </tr>
          </tbody>
        </table>
        <div className="sec-h">{t("pdfCloseout.documents")}</div>
        <ul className="fs-xs u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-sp-1-sp-4 text-ink-700"
        >
          <li>{t("pdfCloseout.executedAgreementAgr01hq221")}</li>
          <li>{t("pdfCloseout.interimReportAcceptedJan20")}</li>
          <li>{t("pdfCloseout.finalReportAcceptedAug4")}</li>
          <li>{t("pdfCloseout.amendment1ScheduleChangeApproved")}</li>
          <li>{t("pdfCloseout.paymentRecordsPay01hq221")}</li>
          <li>{t("pdfCloseout.closeoutSummaryThisDocument")}</li>
        </ul>
        <p className="fs-xs text-ink-500">
          {t("pdfCloseout.closedByDanaOrtizProgram")}
        </p>
        <div
          className="row u-justify-content-space-between u-margin-top-auto u-padding-top-sp-3 u-border-top-1px-solid-line fs-xs text-ink-500"

        >
          <span>{t("pdfCloseout.generatedByOpengrantsGmsAug")}</span>
          <span>{t("pdfCloseout.page1Of1")}</span>
        </div>
      </div>
    </>
  );
}
