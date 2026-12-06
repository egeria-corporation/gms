// SPDX-License-Identifier: AGPL-3.0-only
import type { CSSProperties } from "react";
import { Link } from "react-router";
import { ArrowRight, Clock, Database, File } from "lucide-react";

import { translator } from "../../../i18n/index.tsx";

const t = translator("shared");
export default function EmailReminder() {
  return (
    <>
      <title>{t("emailReminder.emailReportReminder")}</title>
      <div
        className="gms email u-width-640px u-min-height-100vh u-margin-0-auto u-display-flex u-flex-direction-column"
        style={
          { "--tenant": "var(--tenant-default)", "--on-tenant": "var(--surface)" } as CSSProperties
        }
      >
        <div className="u-padding-14px-sp-7 u-bg-hover u-border-bottom-1px-solid-line fs-sm text-ink-500 u-display-flex u-flex-direction-column u-gap-sp-1"
        >
          <div>
            {t.rich("emailReminder.subjectReminderInterimReportDue", { span: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
          <div>
            {t.rich("emailReminder.toAlderCreekFamilyServices", { span: (chunks) => <span className="b text-ink-700">{chunks}</span>, span2: (chunks) => <span className="b text-ink-700">{chunks}</span> })}
          </div>
        </div>
        <div className="hd">
          {t.rich("emailReminder.rcfRiverbendCommunityFoundation", { span: (chunks) => <span className="u-width-sp-9 u-height-sp-9 u-r-sm bg-clear u-border-1-5px-solid-currentcolor u-display-inline-flex u-align-items-center u-justify-content-center fs-xs u-letter-spacing-04em"
          >{chunks}</span> })}
        </div>
        <div className="bd">
          <div className="row u-gap-sp-2">
            <span className="bdg bdg-warn bdg-lg">
              <Clock className="ic" aria-hidden="true" />
              {t("emailReminder.dueIn7Days")}
            </span>
            <span className="small muted">{t("emailReminder.grantAwd01j2q7MobileHealth")}</span>
          </div>
          <h2 className="fs-2xl">{t("emailReminder.yourInterimReportIsDue")}</h2>
          <p>{t("emailReminder.helloAlderCreekTeam")}</p>
          <p>
            {t.rich("emailReminder.theInterimProgressAndFinancial", { span: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <div
            className="card u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-10px u-bg-hover"

          >
            <div className="b fs-md text-ink-900">
              {t("emailReminder.alreadyFilledInForYou")}
            </div>
            <ul className="fs-md u-display-flex u-flex-direction-column u-gap-6px text-ink-700">
              <li className="row u-gap-sp-2 u-align-items-flex-start">
                <span className="prov prov-report u-margin-top-2px">
                  <File className="ic" aria-hidden="true" />
                  {t("emailReminder.fromPriorReport")}
                </span>
                <span>{t("emailReminder.programDescriptionStaffingAndOutcome")}</span>
              </li>
              <li className="row u-gap-sp-2 u-align-items-flex-start">
                <span className="prov prov-qb u-margin-top-2px">
                  <Database className="ic" aria-hidden="true" />
                  {t("emailReminder.fromQuickbooks")}
                </span>
                <span>
                  {t("emailReminder.actualSpendingByBudgetCategory")}
                </span>
              </li>
            </ul>
          </div>
          <p>
            {t.rich("emailReminder.whenRiverbendAcceptsTheReport", { span: (chunks) => <span className="b">{chunks}</span> })}
          </p>
          <Link to="/w/alder-creek/reports" className="btn btn-tenant btn-lg">
            {t("emailReminder.openReport")}
            <ArrowRight className="ic" aria-hidden="true" />
          </Link>
          <p className="fs-md text-ink-500">
            {t("emailReminder.reminderScheduleForThisRequirement")}
          </p>
        </div>
        <div className="ft u-margin-top-auto">
          <span>{t("emailReminder.sentByOpengrantsGmsOn")}</span>
          <span>
            {t.rich("emailReminder.manageNotificationsGmsOpengrantsIo", { link: (chunks) => <Link to="/notifications">{chunks}</Link> })}
          </span>
        </div>
      </div>
    </>
  );
}
