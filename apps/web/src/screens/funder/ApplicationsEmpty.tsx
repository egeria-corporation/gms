// SPDX-License-Identifier: AGPL-3.0-only
import { Link } from "react-router";
import { Inbox } from "lucide-react";
import { useWorkspace } from "../../app/workspace.tsx";
import { FunderShell } from "../../components/shells.tsx";
import { t, useFunderMessages } from "./i18n.ts";

/** What Applications shows a funder who has no program yet: the four steps to the first application. */
export default function ApplicationsEmpty() {
  useFunderMessages();
  const ws = useWorkspace("funder");
  const base = `/w/${ws.handle}`;
  return (
    <>
      <title>{t("applicationsEmpty.applications", { name: ws.name })}</title>
      <FunderShell active="Applications" firstRun>
        <main className="main">
          <div className="crumbs">
            <Link to={base}>{ws.name}</Link>
            <span>›</span>
            <span>{t("applicationsEmpty.applications2")}</span>
          </div>
          <div className="ph">
            <div>
              <div className="title">
                <h1>{t("applicationsEmpty.applications2")}</h1>
              </div>
            </div>
          </div>
          <div className="card empty u-min-height-360px u-justify-content-center u-padding-sp-16-sp-6">
            <Inbox className="ic" aria-hidden="true" />
            <h3 className="fs-2xl">{t("applicationsEmpty.noApplicationsYet")}</h3>
            <p className="fs-lg">
              {t("applicationsEmpty.publishAnOpportunityTo")}
            </p>
            <div className="acts u-margin-top-10px">
              <Link to={`${base}/programs`} className="btn btn-primary btn-lg">
                {t("applicationsEmpty.createAProgram")}
              </Link>
              <Link to={`${base}/import`} className="b fs-md">
                {t("applicationsEmpty.importApplicationsFromCsv")}
              </Link>
            </div>
          </div>
          <div className="card u-padding-18px-sp-5 u-bg-hover">
            <div className="eyebrow u-margin-bottom-sp-3">
              {t("applicationsEmpty.whatHappensNext")}
            </div>
            <div className="stp" role="group" aria-label={t("applicationsEmpty.setupSteps")}>
              <Link to={`${base}/programs`} className="s u-text-decoration-none">
                <span className="n">1</span>
                <div className="u-min-width-0">
                  <div>{t("applicationsEmpty.program")}</div>
                  <div className="small muted u-font-weight-400 u-white-space-normal">
                    {t("applicationsEmpty.budgetDefaultsOwner")}
                  </div>
                </div>
              </Link>
              <div className="ln"></div>
              <Link to={`${base}/opportunities/new`} className="s u-text-decoration-none">
                <span className="n">2</span>
                <div className="u-min-width-0">
                  <div>{t("applicationsEmpty.opportunity")}</div>
                  <div className="small muted u-font-weight-400 u-white-space-normal">
                    {t("applicationsEmpty.fundingDatesWhoCan")}
                  </div>
                </div>
              </Link>
              <div className="ln"></div>
              <Link to={`${base}/forms`} className="s u-text-decoration-none">
                <span className="n">3</span>
                <div className="u-min-width-0">
                  <div>{t("applicationsEmpty.form")}</div>
                  <div className="small muted u-font-weight-400 u-white-space-normal">
                    {t("applicationsEmpty.fieldsPassportPrefillsBudget")}
                  </div>
                </div>
              </Link>
              <div className="ln"></div>
              <Link to={`${base}/opportunities`} className="s u-text-decoration-none">
                <span className="n">4</span>
                <div className="u-min-width-0">
                  <div>{t("applicationsEmpty.launch")}</div>
                  <div className="small muted u-font-weight-400 u-white-space-normal">
                    {t("applicationsEmpty.stagesReviewersChecklistPublic")}
                  </div>
                </div>
              </Link>
            </div>
          </div>
        </main>
      </FunderShell>
    </>
  );
}
