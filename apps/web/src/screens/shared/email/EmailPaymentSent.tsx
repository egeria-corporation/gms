// SPDX-License-Identifier: AGPL-3.0-only
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ArrowRight, Send, Shield } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function EmailPaymentSent() {
  return (
    <>
      <title>{t("emailPaymentSent.emailPaymentSent")}</title>
      <div
        className="gms email u-width-640px u-min-height-100vh u-margin-0-auto u-display-flex u-flex-direction-column"
        style={
          { "--tenant": "var(--tenant-default)", "--on-tenant": "var(--surface)" } as CSSProperties
        }
      >
        <div className="u-padding-14px-sp-7 u-bg-hover u-border-bottom-1px-solid-line fs-sm text-ink-500 u-display-flex u-flex-direction-column u-gap-sp-1"
        >
          <div>
            {t.rich("emailPaymentSent.subjectPaymentSent75000", { span: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
          <div>
            {t.rich("emailPaymentSent.toAlderCreekFamilyServices", { span: (chunks) => <span className="b text-ink-700">{chunks}</span>, span2: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
        </div>
        <div className="hd">
          {t.rich("emailPaymentSent.rcfRiverbendCommunityFoundation", { span: (chunks) => <span className="u-width-sp-9 u-height-sp-9 u-r-sm bg-clear u-border-1-5px-solid-currentcolor u-display-inline-flex u-align-items-center u-justify-content-center fs-xs u-letter-spacing-04em"
          >{chunks}</span> })}
        </div>
        <div className="bd">
          <div className="row u-gap-sp-2">
            <span className="bdg bdg-info bdg-lg">
              <Send className="ic" aria-hidden="true" />
              {t("emailPaymentSent.paymentInitiated")}
            </span>
            <span className="small muted">{t("emailPaymentSent.grantAwd01j2q7Tranche1")}</span>
          </div>
          <h2 className="fs-2xl">{t("emailPaymentSent.n75000IsOnIts")}</h2>
          <p>{t("emailPaymentSent.helloAlderCreekTeam")}</p>
          <p>
            {t.rich("emailPaymentSent.riverbendCommunityFoundationReleasedThe", { span: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <div className="amounts fs-md">
            <div>
              <div className="small muted b">{t("emailPaymentSent.amount")}</div>
              <div className="u-font-family-font-display u-fw-700 fs-2xl text-ink-900">$75,000</div>
              <div className="small muted">{t("emailPaymentSent.tranche1Of3On")}</div>
            </div>
            <div>
              <div className="small muted b">{t("emailPaymentSent.sent")}</div>
              <div className="b u-margin-top-sp-1">
                {t("emailPaymentSent.may252027Ach")}
              </div>
              <div className="small muted">{t("emailPaymentSent.expectedToSettleTheSame")}</div>
            </div>
            <div>
              <div className="small muted b">{t("emailPaymentSent.destination")}</div>
              <div className="b u-margin-top-sp-1">
                {t("emailPaymentSent.riverCityCreditUnion4821")}
              </div>
              <div className="small muted">{t("emailPaymentSent.verifiedInPassportLevelL3")}</div>
            </div>
          </div>
          <p>
            {t("emailPaymentSent.theRemainingScheduleIsUnchanged")}
          </p>
          <div className="bnr bnr-neu">
            <Shield className="ic" aria-hidden="true" />
            <div>
              <div className="t">{t("emailPaymentSent.didnTExpectAPayment")}</div>
              <div className="d">
                {t("emailPaymentSent.contactRiverbendAtGrantsRiverbendcf")}
              </div>
            </div>
          </div>
          <Link to="/w/alder-creek/grants/awd_01J2Q7" className="btn btn-tenant btn-lg">
            {t("emailPaymentSent.viewPayment")}
            <ArrowRight className="ic" aria-hidden="true" />
          </Link>
          <p className="fs-sm text-ink-500">
            {t("emailPaymentSent.passportDisbursementIdPay01j3k9")}
          </p>
        </div>
        <div className="ft u-margin-top-auto">
          <span>{t("emailPaymentSent.sentByOpengrantsGmsOn")}</span>
          <span>
            {t.rich("emailPaymentSent.manageNotificationsGmsOpengrantsIo", { link: (chunks) => <Link to="/notifications">{chunks}</Link> })}
          </span>
        </div>
      </div>
    </>
  );
}
