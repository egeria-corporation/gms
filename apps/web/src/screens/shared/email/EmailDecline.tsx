// SPDX-License-Identifier: AGPL-3.0-only
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ExternalLink, File } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function EmailDecline() {
  return (
    <>
      <title>{t("emailDecline.emailDecisionOnYourLoi")}</title>
      <div
        className="gms email u-width-640px u-min-height-100vh u-margin-0-auto u-display-flex u-flex-direction-column"
        style={
          { "--tenant": "var(--tenant-default)", "--on-tenant": "var(--surface)" } as CSSProperties
        }
      >
        <div className="u-padding-14px-sp-7 u-bg-hover u-border-bottom-1px-solid-line fs-sm text-ink-500 u-display-flex u-flex-direction-column u-gap-sp-1"
        >
          <div>
            {t.rich("emailDecline.subjectDecisionOnYourLoi", { span: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
          <div>
            {t.rich("emailDecline.toPineRidgeLiteracyProject", { span: (chunks) => <span className="b text-ink-700">{chunks}</span>, span2: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
        </div>
        <div className="hd">
          {t.rich("emailDecline.rcfRiverbendCommunityFoundation", { span: (chunks) => <span className="u-width-sp-9 u-height-sp-9 u-r-sm bg-clear u-border-1-5px-solid-currentcolor u-display-inline-flex u-align-items-center u-justify-content-center fs-xs u-letter-spacing-04em"
          >{chunks}</span> })}
        </div>
        <div className="bd">
          <p className="fs-md text-ink-500">{t("emailDecline.may252027")}</p>
          <p>{t("emailDecline.dearPineRidgeLiteracyProject")}</p>
          <p>
            {t.rich("emailDecline.thankYouForSubmittingHealth", { span: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <p>
            {t("emailDecline.theProposedServiceAreaIs")}
          </p>
          <p>
            {t.rich("emailDecline.weEncourageYouToCheck", { span: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <p>{t("emailDecline.questionsAboutThisDecisionCan")}</p>
          <p>
            {t("emailDecline.sincerely")}
            <br />
            {t("emailDecline.danaOrtiz")}
            <br />
            {t("emailDecline.programOfficerRiverbendCommunityFoundation")}
          </p>
          <div className="divider"></div>
          <div className="row u-gap-18px u-flex-wrap-wrap fs-md">
            <Link to="/f/riverbend" className="b row u-gap-6px">
              <ExternalLink className="ic" aria-hidden="true" />
              {t("emailDecline.otherOpenOpportunities")}
            </Link>
            <Link to="/w/alder-creek/applications/app_01HZX4" className="b row u-gap-6px">
              <File className="ic" aria-hidden="true" />
              {t("emailDecline.viewTheDecisionLetterPdf")}
            </Link>
          </div>
          <p className="fs-sm text-ink-500">
            {t("emailDecline.thisLetterWasPreparedFrom")}
          </p>
        </div>
        <div className="ft u-margin-top-auto">
          <span>{t("emailDecline.sentByOpengrantsGmsOn")}</span>
          <span>
            {t.rich("emailDecline.manageNotificationsGmsOpengrantsIo", { link: (chunks) => <Link to="/notifications">{chunks}</Link> })}
          </span>
        </div>
      </div>
    </>
  );
}
