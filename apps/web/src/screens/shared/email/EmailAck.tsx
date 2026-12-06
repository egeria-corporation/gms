// SPDX-License-Identifier: AGPL-3.0-only
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function EmailAck() {
  return (
    <>
      <title>{t("emailAck.emailApplicationReceived")}</title>
      <div
        className="gms email u-width-640px u-min-height-100vh u-margin-0-auto u-display-flex u-flex-direction-column"
        style={
          { "--tenant": "var(--tenant-default)", "--on-tenant": "var(--surface)" } as CSSProperties
        }
      >
        <div className="u-padding-14px-sp-7 u-bg-hover u-border-bottom-1px-solid-line fs-sm text-ink-500 u-display-flex u-flex-direction-column u-gap-sp-1"
        >
          <div>
            {t.rich("emailAck.subjectWeReceivedYourApplication", { span: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
          <div>
            {t.rich("emailAck.toMariaSantosMariaAldercreekfs", { span: (chunks) => <span className="b text-ink-700">{chunks}</span>, span2: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
        </div>
        <div className="hd">
          {t.rich("emailAck.rcfRiverbendCommunityFoundation", { span: (chunks) => <span className="u-width-sp-9 u-height-sp-9 u-r-sm bg-clear u-border-1-5px-solid-currentcolor u-display-inline-flex u-align-items-center u-justify-content-center fs-xs u-letter-spacing-04em"
          >{chunks}</span> })}
        </div>
        <div className="bd">
          <h2 className="fs-2xl">{t("emailAck.weReceivedYourApplication")}</h2>
          <p>{t("emailAck.helloMaria")}</p>
          <p>
            {t.rich("emailAck.alderCreekFamilyServicesSubmitted", { span: (chunks) => <span className="b">{chunks}</span>, span2: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <div
            className="card u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-sp-2 u-bg-hover"

          >
            <div className="b fs-md text-ink-900">
              {t("emailAck.whatHappensNext")}
            </div>
            <ol className="u-list-style-decimal u-padding-left-sp-5 fs-md u-display-flex u-flex-direction-column u-gap-sp-1 text-ink-700"
            >
              <li>{t("emailAck.screeningForEligibilityAndCompleteness")}</li>
              <li>{t("emailAck.reviewByTheCommunityHealth")}</li>
              <li>
                {t.rich("emailAck.aDecisionFromRiverbendBy", { span: (chunks) => <span className="b">{chunks}</span> })}
              </li>
            </ol>
          </div>
          <p>
            {t("emailAck.youCanFollowEveryStep")}
          </p>
          <Link to="/w/alder-creek/applications/app_01HZX4" className="btn btn-tenant btn-lg">
            {t("emailAck.viewApplicationStatus")}
            <ArrowRight className="ic" aria-hidden="true" />
          </Link>
          <div className="doc u-margin-top-sp-1">
            <span className="ft ft-pdf">PDF</span>
            <div className="grow">
              <div className="nm">{t("emailAck.applicationSnapshotApp01hzx4Pdf")}</div>
              <div className="mt">
                <span>{t("emailAck.n186Kb")}</span>
                <span>·</span>
                <span className="mono">{t("emailAck.sha2569c4e1a7b")}</span>
              </div>
            </div>
          </div>
          <div className="doc">
            <span className="ft">{t("emailAck.att")}</span>
            <div className="grow">
              <div className="nm">{t("emailAck.passportAttestationL3Json")}</div>
              <div className="mt">
                <span>{t("emailAck.n4Kb")}</span>
                <span>·</span>
                <span>{t("emailAck.issuedByOpengrantsPassportValid")}</span>
              </div>
            </div>
          </div>
          <p className="fs-md text-ink-500">
            {t("emailAck.questionsReplyToThisEmail")}
          </p>
        </div>
        <div className="ft u-margin-top-auto">
          <span>{t("emailAck.sentByOpengrantsGmsOn")}</span>
          <span>
            {t.rich("emailAck.manageNotificationsGmsOpengrantsIo", { link: (chunks) => <Link to="/notifications">{chunks}</Link> })}
          </span>
        </div>
      </div>
    </>
  );
}
