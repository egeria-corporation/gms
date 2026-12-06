
import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");// SPDX-License-Identifier: AGPL-3.0-only

export default function PdfSnapshot() {
  return (
    <>
      <title>{t("pdfSnapshot.pdfApplicationSnapshot")}</title>
      <div className="gms print u-width-816px u-min-height-100vh u-padding-sp-14-sp-18-sp-12 u-gap-14px">
        <div
          className="row u-justify-content-space-between fs-xs text-ink-500 u-letter-spacing-04em u-text-transform-uppercase u-fw-700 u-border-bottom-1px-solid-line u-padding-bottom-sp-2"

        >
          <span>{t("pdfSnapshot.riverbendCommunityFoundationCommunityHealth")}</span>
          <span>{t("pdfSnapshot.applicationSnapshot")}</span>
        </div>
        <div className="u-display-flex u-flex-direction-column u-gap-6px u-margin-top-sp-2">
          <h1 className="fs-2xl">{t("pdfSnapshot.mobileHealthNavigationForRural")}</h1>
          <div className="fs-sm text-ink-500">
            {t("pdfSnapshot.alderCreekFamilyServicesFull")}
          </div>
        </div>
        <div className="u-border-1px-solid-line u-r-sm u-padding-sp-3-14px u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-6px-sp-6 fs-xs u-bg-hover"
        >
          <div>
            <span className="muted">{t("pdfSnapshot.applicationId")}</span> ·{" "}
            <span className="mono fs-xs">
              {t("pdfSnapshot.app01hzx4")}
            </span>
          </div>
          <div>
            {t.rich("pdfSnapshot.submittedApr16202714", { span: (chunks) => <span className="muted">{chunks}</span> })}
          </div>
          <div>
            {t.rich("pdfSnapshot.formFullProposalV2Pinned", { span: (chunks) => <span className="muted">{chunks}</span> })}
          </div>
          <div>
            <span className="muted">{t("pdfSnapshot.requested")}</span> · $150,000
          </div>
          <div>
            {t.rich("pdfSnapshot.passportAttestationLevelL3Att", { span: (chunks) => <span className="muted">{chunks}</span> })}
          </div>
          <div>
            <span className="muted">{t("pdfSnapshot.documentHash")}</span> ·{" "}
            <span className="mono fs-xs">
              {t("pdfSnapshot.sha2569c4e711a7b")}
            </span>
          </div>
        </div>
        <div className="sec-h">{t("pdfSnapshot.n1Organization")}</div>
        <dl className="f">
          <dt>{t("pdfSnapshot.legalName")}</dt>
          <dd>
            {t.rich("pdfSnapshot.alderCreekFamilyServicesSource", { span: (chunks) => <span className="src">{chunks}</span> })}
          </dd>
          <dt>{t("pdfSnapshot.taxStatus")}</dt>
          <dd>
            {t.rich("pdfSnapshot.n501C3PublicCharity", { span: (chunks) => <span className="src">{chunks}</span> })}
          </dd>
          <dt>{t("pdfSnapshot.mailingAddress")}</dt>
          <dd>
            {t.rich("pdfSnapshot.n418MillRoadAlderCreek", { span: (chunks) => <span className="src">{chunks}</span> })}
          </dd>
          <dt>{t("pdfSnapshot.primaryContact")}</dt>
          <dd>
            {t.rich("pdfSnapshot.mariaSantosExecutiveDirectorSource", { span: (chunks) => <span className="src">{chunks}</span> })}
          </dd>
          <dt>{t("pdfSnapshot.annualOperatingBudget")}</dt>
          <dd>
            {t.rich("pdfSnapshot.n2400000Fy2026Source", { span: (chunks) => <span className="src">{chunks}</span> })}
          </dd>
          <dt>{t("pdfSnapshot.requestedAmount")}</dt>
          <dd>
            $150,000{" "}
            <span className="src text-ink-500">
              {t("pdfSnapshot.entered")}
            </span>
          </dd>
        </dl>
        <div className="sec-h">{t("pdfSnapshot.n2NeedStatement")}</div>
        <p className="fs-sm">
          {t("pdfSnapshot.familiesInTheAlderCreek")}
        </p>
        <p className="fs-sm">
          {t.rich("pdfSnapshot.mobileHealthNavigationPairsA", { span: (chunks) => <span className="src u-c-info">{chunks}</span> })}
        </p>
        <div className="sec-h">{t("pdfSnapshot.n3ApproachActivities")}</div>
        <p className="fs-sm">
          {t("pdfSnapshot.twoNavigatorsCoverAWeekly")}
        </p>
        <table className="tbl fs-xs">
          <thead>
            <tr>
              <th>{t("pdfSnapshot.keyStaff")}</th>
              <th>{t("pdfSnapshot.roleOnProject")}</th>
              <th className="num">{t("pdfSnapshot.fte")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{t("pdfSnapshot.mariaSantos")}</td>
              <td>{t("pdfSnapshot.projectDirector")}</td>
              <td className="num">0.15</td>
            </tr>
            <tr>
              <td>{t("pdfSnapshot.toBeHired")}</td>
              <td>{t("pdfSnapshot.communityHealthNavigator2")}</td>
              <td className="num">2.00</td>
            </tr>
          </tbody>
        </table>
        <div className="sec-h">{t("pdfSnapshot.n4Budget")}</div>
        <table className="tbl bud fs-xs">
          <thead>
            <tr>
              <th>{t("pdfSnapshot.category")}</th>
              <th className="num">{t("pdfSnapshot.requestedFromRiverbend")}</th>
              <th className="num">{t("pdfSnapshot.otherSources")}</th>
              <th className="num">{t("pdfSnapshot.total")}</th>
              <th>{t("pdfSnapshot.notes")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{t("pdfSnapshot.personnel")}</td>
              <td className="num">$96,000</td>
              <td className="num">$24,000</td>
              <td className="num">$120,000</td>
              <td>{t("pdfSnapshot.n2Navigators015Fte")}</td>
            </tr>
            <tr>
              <td>{t("pdfSnapshot.travelVehicle")}</td>
              <td className="num">$28,000</td>
              <td className="num">$0</td>
              <td className="num">$28,000</td>
              <td>{t("pdfSnapshot.vanLeaseFuelMaintenance")}</td>
            </tr>
            <tr>
              <td>{t("pdfSnapshot.supplies")}</td>
              <td className="num">$11,000</td>
              <td className="num">$0</td>
              <td className="num">$11,000</td>
              <td>{t("pdfSnapshot.tabletsPrintedMaterialsVouchers")}</td>
            </tr>
            <tr>
              <td>{t("pdfSnapshot.indirect10")}</td>
              <td className="num">$15,000</td>
              <td className="num">$0</td>
              <td className="num">$15,000</td>
              <td>{t("pdfSnapshot.withinThe10Cap")}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td>{t("pdfSnapshot.total")}</td>
              <td className="num">$150,000</td>
              <td className="num">$24,000</td>
              <td className="num">$174,000</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
        <div className="sec-h">{t("pdfSnapshot.n5Attachments")}</div>
        <table className="tbl fs-xs">
          <thead>
            <tr>
              <th>{t("pdfSnapshot.file")}</th>
              <th>{t("pdfSnapshot.source")}</th>
              <th>{t("pdfSnapshot.size")}</th>
              <th>{t("pdfSnapshot.hash")}</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>{t("pdfSnapshot.irsDeterminationLetterPdf")}</td>
              <td>{t("pdfSnapshot.passportLocker")}</td>
              <td>{t("pdfSnapshot.n412Kb")}</td>
              <td className="mono fs-xs">
                {t("pdfSnapshot.sha2563f9aC21e")}
              </td>
            </tr>
            <tr>
              <td>{t("pdfSnapshot.fy2026AuditedFinancialsXlsx")}</td>
              <td>{t("pdfSnapshot.passportLocker")}</td>
              <td>{t("pdfSnapshot.n11Mb")}</td>
              <td className="mono fs-xs">
                {t("pdfSnapshot.sha2568b1077d4")}
              </td>
            </tr>
            <tr>
              <td>{t("pdfSnapshot.letterOfSupportCopperValley")}</td>
              <td>{t("pdfSnapshot.uploadedByJamalReed")}</td>
              <td>{t("pdfSnapshot.n240Kb")}</td>
              <td className="mono fs-xs">
                {t("pdfSnapshot.sha256E20455f0")}
              </td>
            </tr>
          </tbody>
        </table>
        <div
          className="row u-justify-content-space-between u-margin-top-auto u-padding-top-sp-3 u-border-top-1px-solid-line fs-xs text-ink-500"

        >
          <span>{t("pdfSnapshot.generatedByOpengrantsGmsApr")}</span>
          <span>{t("pdfSnapshot.page1Of2")}</span>
        </div>
      </div>
    </>
  );
}
