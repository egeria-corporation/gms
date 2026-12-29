// SPDX-License-Identifier: AGPL-3.0-only
// The applicant dashboard at phone width, as the 390px artboard draws it: a greeting, the Passport
// readiness list with one full-width action, one card per active application, then reports,
// payments, messages and tasks. Same data as the desktop dashboard (../Dashboard.tsx).
import { Link } from "react-router";
import { CircleCheck, CircleDashed, CircleX, Clock, Search } from "lucide-react";
import type { ApplicantReadiness, MyApplication } from "../../../api/applicant.ts";
import { useApplicantQuery } from "../../../api/applicantHooks.ts";
import { useWorkspace } from "../../../app/workspace.tsx";
import { accentOf, closesPhrase, firstName, FunderChip, greeting, Loaded } from "../../../components/applicant.tsx";
import { PhoneShell } from "../../../components/PhoneShell.tsx";
import { usePassportFlags } from "../../../api/launchHooks.ts";
import { LevelBadge, VerificationBadge, StatusBadge } from "../../../components/status.tsx";
import { EmptyState } from "../../../components/ui.tsx";
import { formatDate } from "../../../lib/format.ts";
import { appNow } from "../../../lib/now.ts";
import { pickUpNext } from "../../../lib/upNext.ts";
import { loadDashboard, Messages, PassportStatusLine, Payments, ReportsDue, Tasks, UpNextCard } from "../Dashboard.tsx";
import { t, useApplicantText } from "../i18n.ts";
import { readinessWords } from "../../../lib/readinessText.ts";

const CHECK = {
  pass: { cls: "rc-pass", icon: CircleCheck, get word() { return t("dashboard.check.pass"); } },
  fail: { cls: "rc-fail", icon: CircleX, get word() { return t("dashboard.check.fail"); } },
  unknown: { cls: "rc-unk", icon: CircleDashed, get word() { return t("dashboard.check.unknown"); } },
};

function Readiness({ readiness, base }: { readiness: ApplicantReadiness; base: string }) {
  const passportFlags = usePassportFlags();
  return (
    <section className="card" aria-labelledby="ready-h">
      <div className="card-h u-padding-14px-sp-4">
        <h3 className="fs-lg" id="ready-h">
          {readiness.linked ? t("dashboardPhone.passportReadiness") : t("dashboardPhone.readiness")}
        </h3>
        {readiness.linked ? <LevelBadge level={readiness.level} /> : <VerificationBadge verification={{ source: "self_declared", level: null }} />}
      </div>
      <div className="card-b u-padding-bottom-0">
        <PassportStatusLine linked={readiness.linked} level={readiness.level} />
      </div>
      <div className="card-b u-padding-sp-3-sp-4-sp-4 u-display-flex u-flex-direction-column u-gap-10px">
        <ul className="rc fs-lg">
          {readiness.checks.map((c, i) => {
            const look = CHECK[c.state];
            return (
              <li key={c.key} className={`rc-row ${look.cls} u-padding-sp-2-0`} style={{ ...(i === 0 ? { borderTop: 0 } : {}) }}>
                <look.icon className="ic" role="img" aria-label={look.word} />
                <div>
                  <div className="l">{readinessWords(c).label}</div>
                  <div className="r">{readinessWords(c).reason}</div>
                </div>
                <span></span>
              </li>
            );
          })}
        </ul>
        {readiness.linked ? (
          <Link to={`${base}/organization`} className="btn btn-secondary btn-lg btn-block">
            {t("dashboardPhone.manageInPassport")}
          </Link>
        ) : passportFlags.linking ? (
          <Link to="/onboarding/applicant" className="btn btn-primary btn-lg btn-block">
            {t("dashboardPhone.connectPassport")}
          </Link>
        ) : null}
      </div>
    </section>
  );
}

function ApplicationCard({ app, base, progress }: { app: MyApplication; base: string; progress?: { done: number; total: number } }) {
  const editable = app.status === "draft" || app.status === "revision_requested";
  const closes = editable ? closesPhrase(app.stage.closes) : null;
  return (
    <Link to={`${base}/applications/${app.id}${editable ? "/edit" : ""}`} className="card u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-10px u-text-decoration-none color-inherit">
      <FunderChip className="u-align-self-flex-start" name={app.funder.name} accent={accentOf(app.funder.brand)} />
      <div className="u-fw-700 u-color-og-navy-dark fs-xl u-line-height-1-3">{app.title}</div>
      <div className="row wrap u-gap-sp-2">
        <span className="small muted">{app.stage.label}</span>
        <StatusBadge kind="application" status={app.status} />
      </div>
      <div className="row u-justify-content-space-between u-gap-sp-2 u-flex-wrap-wrap">
        {closes ? (
          <span className={closes.urgent ? "row small b u-gap-5px text-warn" : "row small b u-gap-5px"}>
            <Clock className="ic" aria-hidden="true" />
            {closes.text}
          </span>
        ) : (
          <span className="small muted">{app.submittedAt ? t("dashboard.submittedOn", { date: formatDate(app.submittedAt) }) : app.opportunity.title}</span>
        )}
        {progress && progress.total > 0 && <span className="small muted">{t("dashboard.sectionsOf", { done: progress.done, total: progress.total })}</span>}
      </div>
    </Link>
  );
}

export default function DashboardPhone() {
  useApplicantText();
  const ws = useWorkspace("applicant");
  const base = `/w/${ws.handle}`;
  const query = useApplicantQuery(loadDashboard, [ws.id]);
  return (
    <>
      <title>{t("dashboard.pageTitle", { workspace: ws.name })}</title>
      <PhoneShell title={t("dashboardPhone.dashboard")} active="Dashboard">
        <main className="main u-flex-1">
          <div className="u-display-flex u-flex-direction-column u-gap-sp-1">
            <span className="eyebrow">{ws.name}</span>
            <h2 className="fs-2xl">
              {greeting()}, {firstName(ws.member.name)}
            </h2>
          </div>
          <Loaded query={query} label={t("dashboardPhone.loadingYourDashboard")}>
            {(d) => {
              const featured = pickUpNext({ ...d.next, now: appNow() }, base);
              const rest = d.applications.filter((a) => a.id !== featured?.subjectId);
              return (
              <div className="phone-home">
                <div className="phone-upnext">
                  <UpNextCard next={d.next} base={base} progress={featured ? d.progress[featured.subjectId] : undefined} />
                </div>
                <div className="phone-messages">
                  <Messages threads={d.threads} applications={d.applications} base={base} />
                </div>
                <div className="phone-readiness">
                  <Readiness readiness={d.readiness} base={base} />
                </div>
                <div className="phone-rest">
                {(rest.length > 0 || !featured) && <section className="u-display-flex u-flex-direction-column u-gap-10px" aria-labelledby="apps-h">
                  <div className="row u-justify-content-space-between">
                    <h3 className="fs-lg" id="apps-h">
                      {t("dashboardPhone.activeApplications")}
                    </h3>
                    <Link to={`${base}/find`} className="small b">
                      {t("dashboardPhone.findFunding")}
                    </Link>
                  </div>
                  {rest.length ? (
                    rest.map((a) => <ApplicationCard key={a.id} app={a} base={base} progress={d.progress[a.id]} />)
                  ) : featured ? null : (
                    <div className="card">
                      <EmptyState icon={Search} title={t("dashboardPhone.nothingInProgress")} actions={<Link to={`${base}/find`} className="btn btn-primary">{t("dashboardPhone.findFunding")}</Link>}>
                        {t("dashboardPhone.startAnApplicationWithYourPassport")}
                      </EmptyState>
                    </div>
                  )}
                </section>}
                {d.awards.length > 0 && <ReportsDue awards={d.awards} base={base} />}
                {d.awards.length > 0 && <Payments awards={d.awards} base={base} phone />}
                <Tasks tasks={d.tasks} applications={d.applications} base={base} />
                </div>
              </div>
              );
            }}
          </Loaded>
        </main>
      </PhoneShell>
    </>
  );
}
