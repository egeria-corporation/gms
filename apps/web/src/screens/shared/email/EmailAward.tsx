// SPDX-License-Identifier: AGPL-3.0-only
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ArrowRight, Mail } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function EmailAward() {
  return (
    <>
      <title>{t("emailAward.emailAwardOffer")}</title>
      <div
        className="gms email u-width-640px u-min-height-100vh u-margin-0-auto u-display-flex u-flex-direction-column"
        style={
          { "--tenant": "var(--tenant-default)", "--on-tenant": "var(--surface)" } as CSSProperties
        }
      >
        <div className="u-padding-14px-sp-7 u-bg-hover u-border-bottom-1px-solid-line fs-sm text-ink-500 u-display-flex u-flex-direction-column u-gap-sp-1"
        >
          <div>
            {t.rich("emailAward.subjectAwardOffer150000", { span: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
          <div>
            {t.rich("emailAward.toMariaSantosMariaAldercreekfs", { span: (chunks) => <span className="b text-ink-700">{chunks}</span>, span2: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
        </div>
        <div className="hd">
          {t.rich("emailAward.rcfRiverbendCommunityFoundation", { span: (chunks) => <span className="u-width-sp-9 u-height-sp-9 u-r-sm bg-clear u-border-1-5px-solid-currentcolor u-display-inline-flex u-align-items-center u-justify-content-center fs-xs u-letter-spacing-04em"
          >{chunks}</span> })}
        </div>
        <div className="bd">
          <div className="row u-gap-sp-2">
            <span className="bdg bdg-info bdg-lg">
              <Mail className="ic" aria-hidden="true" />
              {t("emailAward.awardOffered")}
            </span>
            <span className="small muted">{t("emailAward.communityHealthGrants2027")}</span>
          </div>
          <h2 className="fs-2xl">{t("emailAward.riverbendIsOfferingAlderCreek")}</h2>
          <p>{t("emailAward.helloMaria")}</p>
          <p>
            {t.rich("emailAward.theCommunityHealthPanelHas", { span: (chunks) => <span className="b">{chunks}</span>, span2: (chunks) => <span className="b">{chunks}</span>, span3: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <div
            className="card u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-10px u-bg-hover"

          >
            <div className="b fs-md text-ink-900">
              {t("emailAward.toAccept")}
            </div>
            <ol className="u-list-style-decimal u-padding-left-sp-5 fs-md u-display-flex u-flex-direction-column u-gap-6px text-ink-700"
            >
              <li>
                {t.rich("emailAward.openTheGrantAndChoose", { span: (chunks) => <span className="b">{chunks}</span> })}
              </li>
              <li>
                {t("emailAward.reviewTheGrantAgreementStandard")}
              </li>
              <li>
                {t("emailAward.nothingElseIsNeededFor")}
              </li>
            </ol>
          </div>
          <p>
            {t.rich("emailAward.pleaseAcceptByJune2", { span: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <Link to="/w/alder-creek/grants/awd_01J2Q7/offer" className="btn btn-tenant btn-lg">
            {t("emailAward.reviewAndAccept")}
            <ArrowRight className="ic" aria-hidden="true" />
          </Link>
          <div className="doc u-margin-top-sp-1">
            <span className="ft ft-pdf">PDF</span>
            <div className="grow">
              <div className="nm">{t("emailAward.awardLetterAlderCreekFamily")}</div>
              <div className="mt">
                <span>{t("emailAward.n92Kb")}</span>
                <span>·</span>
                <span>{t("emailAward.awardLetterV4SignedBy")}</span>
              </div>
            </div>
          </div>
          <p className="fs-md text-ink-500">
            {t("emailAward.paymentScheduleAfterExecution75")}
          </p>
        </div>
        <div className="ft u-margin-top-auto">
          <span>{t("emailAward.sentByOpengrantsGmsOn")}</span>
          <span>
            {t.rich("emailAward.manageNotificationsGmsOpengrantsIo", { link: (chunks) => <Link to="/notifications">{chunks}</Link> })}
          </span>
        </div>
      </div>
    </>
  );
}
