// SPDX-License-Identifier: AGPL-3.0-only
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ArrowRight, RotateCcw } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function EmailRevision() {
  return (
    <>
      <title>{t("emailRevision.emailRevisionRequested")}</title>
      <div
        className="gms email u-width-640px u-min-height-100vh u-margin-0-auto u-display-flex u-flex-direction-column"
        style={
          { "--tenant": "var(--tenant-default)", "--on-tenant": "var(--surface)" } as CSSProperties
        }
      >
        <div className="u-padding-14px-sp-7 u-bg-hover u-border-bottom-1px-solid-line fs-sm text-ink-500 u-display-flex u-flex-direction-column u-gap-sp-1"
        >
          <div>
            {t.rich("emailRevision.subjectRevisionRequestedRuralTelehealth", { span: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
          <div>
            {t.rich("emailRevision.toCopperValleyClinicAdmin", { span: (chunks) => <span className="b text-ink-700">{chunks}</span>, span2: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
        </div>
        <div className="hd">
          {t.rich("emailRevision.rcfRiverbendCommunityFoundation", { span: (chunks) => <span className="u-width-sp-9 u-height-sp-9 u-r-sm bg-clear u-border-1-5px-solid-currentcolor u-display-inline-flex u-align-items-center u-justify-content-center fs-xs u-letter-spacing-04em"
          >{chunks}</span> })}
        </div>
        <div className="bd">
          <div className="row u-gap-sp-2">
            <span className="bdg bdg-warn bdg-lg">
              <RotateCcw className="ic" aria-hidden="true" />
              {t("emailRevision.revisionRequested")}
            </span>
            <span className="small muted">{t("emailRevision.communityHealthGrants2027Full")}</span>
          </div>
          <h2 className="fs-2xl">{t("emailRevision.twoChangesBeforeReviewContinues")}</h2>
          <p>{t("emailRevision.helloCopperValleyClinicTeam")}</p>
          <p>
            {t.rich("emailRevision.iHaveReadRuralTelehealth", { span: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <div
            className="card u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-10px u-bg-hover"

          >
            <div className="b fs-md text-ink-900">
              {t("emailRevision.requestedChanges")}
            </div>
            <ol className="u-list-style-decimal u-padding-left-sp-5 fs-md u-display-flex u-flex-direction-column u-gap-6px text-ink-700"
            >
              <li>
                {t.rich("emailRevision.budgetNarrativeTheBudgetTable", { span: (chunks) => <span className="b">{chunks}</span> })}
              </li>
              <li>
                {t.rich("emailRevision.serviceAreaMapTheAttached", { span: (chunks) => <span className="b">{chunks}</span> })}
              </li>
            </ol>
          </div>
          <p>
            {t.rich("emailRevision.onlyTheBudgetSectionAnd", { span: (chunks) => <span className="b">{chunks}</span>, span2: (chunks) => <span className="b">{chunks}</span>, span3: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <Link to="/w/alder-creek/applications/app_01HZX4" className="btn btn-tenant btn-lg">
            {t("emailRevision.respondToRevisionRequest")}
            <ArrowRight className="ic" aria-hidden="true" />
          </Link>
          <p className="fs-md text-ink-500">
            {t("emailRevision.youCanAlsoReplyTo")}
          </p>
        </div>
        <div className="ft u-margin-top-auto">
          <span>{t("emailRevision.sentByOpengrantsGmsOn")}</span>
          <span>
            {t.rich("emailRevision.manageNotificationsGmsOpengrantsIo", { link: (chunks) => <Link to="/notifications">{chunks}</Link> })}
          </span>
        </div>
      </div>
    </>
  );
}
