// SPDX-License-Identifier: AGPL-3.0-only
// Funder dashboard: what needs a person today. Counts, the pipeline of each competition by stage,
// committed money by program, open tasks, agent requests awaiting approval, and payee alerts
// (holds, destination changes, level drops) as Passport reports them. A published opportunity that
// is not taking applications sits in Needs attention, with a way to start, not in the checklist.
import { useAppConfig } from "../../api/launchHooks.ts";
import { Link } from "react-router";
import { Bot, Briefcase, ChevronDown, CircleAlert, CirclePause, ClipboardCheck, Eye, Gavel, Info } from "lucide-react";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import type { Task } from "../../api/funder.ts";
import type { PaymentAlert } from "../../api/funderMoney.ts";
import { useIsPhone } from "../../app/usePhone.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { FunderShell } from "../../components/shells.tsx";
import { DigestPrompt } from "../../components/DigestPrompt.tsx";
import { AnimatedNumber, EmptyState, ErrorBanner, Loading, PageHeader } from "../../components/ui.tsx";
import { formatDate, formatMinor } from "../../lib/format.ts";
import { canWritePrograms, isReviewOnly } from "../../lib/roles.ts";
import { appNow } from "../../lib/now.ts";
import { ActivityTimeline } from "../../components/ActivityTimeline.tsx";
import { ApprovalCard } from "./Approvals.tsx";
import { ReviewerHome } from "./ReviewerHome.tsx";
import { approvalSubjects, timeAgo, usePeople } from "./shared.tsx";
import { publishedNotTaking } from "./applicationsStatus.tsx";
import { useFundFilter } from "../../components/FundSwitcher.tsx";
import { intlLocale } from "../../i18n/index.tsx";
import { t, useFunderMessages } from "./i18n.ts";

const STAGE_TONE = ["t0", "t1", "t2", "t3"] as const;
const OPEN = ["submitted", "screening", "under_review", "revision_requested", "interview", "recommended"];

/** A hold the funder cannot clear themselves. The row says so, and when the detail says it lifts. */
const WAITS = new Set(["destination_change_pending", "freeze_window", "unverified_external"]);

function alertLook(alert: PaymentAlert): { icon: typeof Info; label: string; blocks: boolean } {
  if (alert.tone === "danger") return { icon: CircleAlert, label: t("funderDashboard.blocksPayment"), blocks: true };
  if (alert.kind === "held") return { icon: CirclePause, label: t("funderDashboard.blocksRelease"), blocks: true };
  if (alert.tone === "warn") return { icon: Info, label: t("funderDashboard.alertWarning"), blocks: false };
  return { icon: Info, label: t("funderDashboard.alertNote"), blocks: false };
}

function ProgramChart({ programs, base }: { programs: { programId: string | null; name: string; committedMinor: number; paidMinor: number; budgetMinor: number | null }[]; base: string }) {
  return (
    <div className="card-b u-display-flex u-flex-direction-column u-gap-14px">
      {programs.map((p) => {
        const committed = p.committedMinor;
        const paid = p.paidMinor;
        const budget = p.budgetMinor ?? 0;
        const pct = (n: number) => (budget ? `${Math.min(100, (n / budget) * 100)}%` : "0%");
        return (
          <div key={p.programId} className="bar-h">
            <Link to={`${base}/programs/${p.programId}`} className="b text-ink-900">
              {p.name}
            </Link>
            <div className="trk" role="img" aria-label={t("funderDashboard.committedPaidOf", { amount: formatMinor(committed), amount2: formatMinor(paid), amount3: formatMinor(budget) })}>
              <div className="f1" style={{ width: pct(paid) }}></div>
              <div className="f2" style={{ width: pct(Math.max(0, committed - paid)) }}></div>
            </div>
            <span className="num small">
              {formatMinor(committed)} / {formatMinor(budget)}
            </span>
          </div>
        );
      })}
      <div className="row small muted u-gap-14px">
        <span>{t("funderDashboard.darkPaidFromPassport")}</span>
        <span>{t("funderDashboard.lightCommittedNotYet")}</span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  useFunderMessages();
  const { facilitatedPayments } = useAppConfig();
  const ws = useWorkspace("funder");
  const base = `/w/${ws.handle}`;
  const programs = useApiQuery((api) => api.listPrograms(), []);
  const competitions = useApiQuery((api) => api.listCompetitions(), []);
  const opportunities = useApiQuery((api) => api.listOpportunities(), []);
  const apps = useApiQuery((api) => api.listApplications({ pageSize: 100 }), []);
  const assignments = useApiQuery((api) => api.listAssignments(), []);
  const awards = useApiQuery((api) => api.listAwards(), []);
  const tasks = useApiQuery((api) => api.listTasks({ open: true, mine: true }), []);
  const approvals = useApiQuery((api) => api.listApprovals("pending"), []);
  const alerts = useApiQuery((api) => api.paymentAlerts(), []);
  const payments = useApiQuery((api) => api.paymentsReadiness(), []);
  const portfolio = useApiQuery((api) => api.portfolio(), []);
  const activity = useApiQuery((api) => api.listLedger({ pageSize: 6 }), []);
  const { person } = usePeople();
  const done = useApiMutation((api, task: Task) => api.updateTask(task.id, { done: true }));

  // The fund chosen in the switcher: programs, their opportunities, competitions, applications and awards.
  const fund = useFundFilter();
  const inFund = (() => {
    if (!fund.current) return null;
    const programIds = new Set((programs.data ?? []).filter(fund.keepProgram).map((p) => p.id));
    const oppIds = new Set((opportunities.data ?? []).filter((o) => o.programId && programIds.has(o.programId)).map((o) => o.id));
    const compIds = new Set((competitions.data ?? []).filter((c) => oppIds.has(c.opportunityId)).map((c) => c.id));
    return { programIds, oppIds, compIds };
  })();
  const fundOpportunities = inFund ? opportunities.data?.filter((o) => inFund.oppIds.has(o.id)) : opportunities.data;
  const fundCompetitions = inFund ? competitions.data?.filter((c) => inFund.compIds.has(c.id)) : competitions.data;
  const fundApps = inFund ? apps.data?.items.filter((a) => inFund.compIds.has(a.competitionId)) : apps.data?.items;
  const fundAwards = inFund ? awards.data?.filter((a) => a.programId && inFund.programIds.has(a.programId)) : awards.data;
  const counts: Record<string, number> = inFund ? (fundApps ?? []).reduce<Record<string, number>>((m, a) => ({ ...m, [a.status]: (m[a.status] ?? 0) + 1 }), {}) : (apps.data?.counts ?? {});
  const open = OPEN.reduce((n, s) => n + (counts[s] ?? 0), 0);
  const appIds = inFund ? new Set((fundApps ?? []).map((a) => a.id)) : null;
  const reviewsOpen = assignments.data?.filter((a) => ["assigned", "coi_declared", "in_progress"].includes(a.status) && (!appIds || appIds.has(a.applicationId))) ?? [];
  const toCountersign = fundAwards?.filter((a) => a.status === "accepted").length ?? 0;
  const phone = useIsPhone();
  const role = ws.member.role ?? "admin";
  const reviewHome = isReviewOnly(role);
  const mayCreate = canWritePrograms(role);
  const firstRun = programs.status === "ready" && programs.data.length === 0;
  // Published opportunities applicants can find but cannot apply to yet.
  const notTaking = fundOpportunities && competitions.data ? fundOpportunities.filter((o) => publishedNotTaking(o, competitions.data!)) : [];
  const today = appNow();
  const hello = today.getHours() < 12 ? t("funderDashboard.goodMorning") : today.getHours() < 18 ? t("funderDashboard.goodAfternoon") : t("funderDashboard.goodEvening");
  // Dated work first, then whatever has been waiting longest. An accepted award has no
  // waiting-since time on the payload, so it sorts after anything with a date.
  const next = [
    ...(tasks.data ?? []).map((task) => ({ id: `task-${task.id}`, title: task.title, kind: "task" as const, task, deadline: task.dueAt ? Date.parse(task.dueAt) : Number.POSITIVE_INFINITY, waited: Date.parse(task.createdAt) })),
    ...(approvals.data ?? []).map((approval) => ({ id: `apr-${approval.id}`, title: approval.description || approval.tool, kind: "approval" as const, task: undefined, deadline: Number.POSITIVE_INFINITY, waited: Date.parse(approval.createdAt) })),
    ...(fundAwards?.filter((award) => award.status === "accepted") ?? []).map((award) => ({ id: `awd-${award.id}`, title: award.title, kind: "award" as const, href: `${base}/awards/${award.id}/agreement`, task: undefined, deadline: Number.POSITIVE_INFINITY, waited: Number.POSITIVE_INFINITY })),
  ].sort((a, b) => {
    const dated = Number.isFinite(a.deadline) !== Number.isFinite(b.deadline) ? (Number.isFinite(a.deadline) ? -1 : 1) : 0;
    if (dated) return dated;
    if (a.deadline !== b.deadline) return a.deadline - b.deadline;
    return a.waited - b.waited;
  });
  const subjects = approvalSubjects(apps.data?.items ?? [], assignments.data ?? []);
  const deadlineRows = [
    ...(fundCompetitions ?? []).flatMap((c) =>
      c.stages.flatMap((s) => {
        if (!s.closes || Date.parse(s.closes) < today.getTime()) return [];
        return [{ id: `${c.id}-${s.key}`, at: Date.parse(s.closes), text: t("funderDashboard.closes", { label: `${c.title} · ${s.label}`, date: formatDate(s.closes) }) }];
      }),
    ),
    ...(tasks.data ?? []).flatMap((task) => (task.dueAt ? [{ id: task.id, at: Date.parse(task.dueAt), text: `${task.title} · ${formatDate(task.dueAt)}` }] : [])),
  ].sort((a, b) => a.at - b.at);

  return (
    <>
      <title>{t("funderDashboard.dashboard", { name: ws.name })}</title>
      <FunderShell active="Dashboard" firstRun={firstRun}>
        <main className="main today-page">
          <PageHeader
            crumbs={[{ label: ws.name, to: base }, { label: t("funderDashboard.dashboard2") }]}
            title={t("funderDashboard.helloName", { hello, name: ws.member.name.trim().split(/\s+/)[0] || ws.member.name })}
            meta={
              <>
                <span>{today.toLocaleDateString(intlLocale(), { weekday: "long", month: "short", day: "numeric", year: "numeric" })}</span>
                <span>·</span>
                <span>{t("funderDashboard.openCompetitions", { count: fundCompetitions?.filter((c) => c.status === "open").length ?? 0 })}</span>
                {fund.current && (
                  <>
                    <span>·</span>
                    <span>{fund.current.name}</span>
                  </>
                )}
              </>
            }
            actions={
              !mayCreate || programs.status !== "ready" ? null : firstRun ? (
                <Link to={`${base}/programs`} className="btn btn-primary">
                  {t("funderDashboard.createAProgram")}
                </Link>
              ) : (
                <Link to={`${base}/opportunities/new`} className="btn btn-primary">
                  {t("funderDashboard.newOpportunity")}
                </Link>
              )
            }
          />

          {reviewHome ? (
            <ReviewerHome handle={ws.handle} />
          ) : firstRun ? (
            <div className="card">
              <EmptyState
                icon={Briefcase}
                title={mayCreate ? t("funderDashboard.startWithAProgram") : t("funderDashboard.noProgramYet")}
                actions={
                  mayCreate ? (
                    <Link to={`${base}/programs`} className="btn btn-primary">
                      {t("funderDashboard.createAProgram")}
                    </Link>
                  ) : undefined
                }
              >
                {mayCreate ? t("funderDashboard.aProgramHoldsA") : t("funderDashboard.whoCreatesProgram")}
              </EmptyState>
            </div>
          ) : (
            <>
<div className="today-board grid-main-side">
                  <div className="stack-20 today-main">
                  <section className="card today-pipeline" aria-labelledby="pipeline-h">
                    <div className="card-h">
                      <h3 id="pipeline-h">{t("funderDashboard.pipeline")}</h3>
                      <Link to={`${base}/applications`} className="small b">
                        {t("funderDashboard.allApplications")}
                      </Link>
                    </div>
                    <div className="card-b u-display-flex u-flex-direction-column u-gap-18px">
                      {(competitions.status === "loading" || apps.status === "loading") && <Loading label={t("funderDashboard.loadingThePipeline")} />}
                      {apps.status === "error" && <ErrorBanner error={apps.error} onRetry={apps.reload} />}
                      {fundCompetitions?.length === 0 && <p className="muted">{fund.current ? t("funderDashboard.noCompetitionsInYet", { name: fund.current.name }) : t("funderDashboard.noCompetitionsYetOpen")}</p>}
                      {fundCompetitions?.map((c) => {
                        const mine = fundApps?.filter((a) => a.competitionId === c.id) ?? [];
                        const decided = mine.filter((a) => ["accepted", "declined", "waitlisted"].includes(a.status)).length;
                        return (
                          <div key={c.id} className="stack-8">
                            <div className="between">
                              <Link to={`${base}/competitions/${c.id}`} className="b text-ink-900">
                                {c.title}
                              </Link>
                              <span className="small muted">{t("funderDashboard.received", { count: mine.length })}</span>
                            </div>
                            <div className="pipe" role="group" aria-label={t("funderDashboard.pipelineByStage", { title: c.title })}>
                              {c.stages.map((s, i) => {
                                const n = mine.filter((a) => a.stage === s.key && !["accepted", "declined", "waitlisted"].includes(a.status)).length;
                                return (
                                  <Link key={s.key} to={`${base}/applications?stage=${encodeURIComponent(s.key)}`} className={STAGE_TONE[i % STAGE_TONE.length]} style={{ flex: Math.max(n, 1) }} title={t("funderDashboard.stageCount", { label: s.label, n })}>
                                    {s.label} {n}
                                  </Link>
                                );
                              })}
                              <Link to={`${base}/competitions/${c.id}/panel`} className="decided" style={{ flex: Math.max(decided, 1) }} title={t("funderDashboard.decided", { decided })}>
                                {t("funderDashboard.decided2", { decided })}
                              </Link>
                            </div>
                            <div className="pipe-closes row small muted u-gap-14px u-flex-wrap-wrap">
                              {c.stages.map((s) => (
                                <span key={s.key}>
                                  {t("funderDashboard.closes", { label: s.label, date: formatDate(s.closes) })}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  <div className="grid-4 today-stats">
                    <Link to={`${base}/applications`} className="stat">
                      <span className="stat-l">{t("funderDashboard.openApplications")}</span>
                      <span className="stat-v">{apps.status === "ready" ? <AnimatedNumber value={open} /> : "—"}</span>
                      <span className="stat-d">
                        <Eye className="ic ic-sm" aria-hidden="true" />
                        {t("funderDashboard.underReviewNeedScreening", { under_review: counts.under_review ?? 0, submitted: counts.submitted ?? 0 })}
                      </span>
                    </Link>
                    <Link to={`${base}/reviews/assign`} className="stat">
                      <span className="stat-l">{t("funderDashboard.reviewsOutstanding")}</span>
                      <span className="stat-v">{assignments.status === "ready" ? <AnimatedNumber value={reviewsOpen.length} /> : "—"}</span>
                      <span className="stat-d">
                        <ClipboardCheck className="ic ic-sm" aria-hidden="true" />
                        {t("funderDashboard.reviewers", { size: new Set(reviewsOpen.map((a) => a.reviewerUserId)).size })}
                      </span>
                    </Link>
                    <Link to={`${base}/awards`} className="stat">
                      <span className="stat-l">{t("funderDashboard.agreementsToCountersign")}</span>
                      <span className="stat-v">{awards.status === "ready" ? <AnimatedNumber value={toCountersign} /> : "—"}</span>
                      <span className="stat-d">
                        <Gavel className="ic ic-sm" aria-hidden="true" />
                        {t("funderDashboard.awards", { count: fundAwards?.length ?? 0 })}
                      </span>
                    </Link>
                    <Link to={`${base}/approvals`} className="stat">
                      <span className="stat-l">{t("funderDashboard.agentRequests")}</span>
                      <span className="stat-v">{approvals.status === "ready" ? <AnimatedNumber value={approvals.data.length} /> : "—"}</span>
                      <span className="stat-d">
                        <Bot className="ic ic-sm" aria-hidden="true" />
                        {t("funderDashboard.awaitingAPerson")}
                      </span>
                    </Link>
                  </div>

                  {(() => {
                    const programs = (portfolio.status === "ready" ? portfolio.data.programs : []).filter((p) => !inFund || (p.programId !== null && inFund.programIds.has(p.programId)));
                    return phone ? (
                      <details className="card today-chart">
                        <summary className="card-h">
                          <span className="b">{t("funderDashboard.committedVsPaidBy")}</span>
                          <ChevronDown className="ic" aria-hidden="true" />
                        </summary>
                        <ProgramChart programs={programs} base={base} />
                      </details>
                    ) : (
                      <section className="card today-chart" aria-labelledby="programs-h">
                        <div className="card-h">
                          <h3 id="programs-h">{t("funderDashboard.committedVsPaidBy")}</h3>
                          <Link to={`${base}/analytics`} className="small b">
                            {t("funderDashboard.analytics")}
                          </Link>
                        </div>
                        <ProgramChart programs={programs} base={base} />
                      </section>
                    );
                  })()}

                  {notTaking.length > 0 && (
                    <section className="card today-rest" aria-labelledby="attention-h">
                      <div className="card-h">
                        <h3 id="attention-h">{t("funderDashboard.needsAttention")}</h3>
                      </div>
                      <ul>
                        {notTaking.map((o) => (
                          <li key={`open-${o.id}`} className="row u-gap-sp-3 u-padding-10px-sp-5 u-border-bottom-1px-solid-border-1">
                            <CirclePause className="ic" aria-hidden="true" />
                            <span className="grow">{o.title}</span>
                            <Link to={`${base}/opportunities/${o.id}/edit#applications`} className="btn btn-sm btn-secondary" aria-label={t("funderDashboard.startTakingApplicationsFor", { title: o.title })}>
                              {t("funderDashboard.startTakingApplications")}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </section>
                  )}

                  <section className="card today-deadlines" aria-labelledby="deadlines-h">
                    <div className="card-h">
                      <h3 id="deadlines-h">{t("funderDashboard.nextDeadlines")}</h3>
                    </div>
                    {deadlineRows.length === 0 ? (
                      <p className="card-b muted">{t("funderDashboard.noDeadlines")}</p>
                    ) : (
                      <ul>
                        {deadlineRows.map((row) => (
                          <li key={row.id} className="hairline pad-row">{row.text}</li>
                        ))}
                      </ul>
                    )}
                  </section>

                  <section className="card today-tasks" aria-labelledby="tasks-h">
                    <div className="card-h">
                      <h3 id="tasks-h">{t("funderDashboard.myTasks")}</h3>
                      <span className="small muted">{t("funderDashboard.open", { count: tasks.data?.length ?? 0 })}</span>
                    </div>
                    {tasks.status === "error" && <ErrorBanner error={tasks.error} onRetry={tasks.reload} />}
                    {done.error !== null && <ErrorBanner error={done.error} />}
                    {next.length === 0 && <div className="card-b muted">{t("funderDashboard.nothingWaitingOnYou")}</div>}
                    <ul>
                      {next.map((row) => {
                        if (row.kind === "task" && row.task) {
                          const task = row.task;
                          const overdue = task.dueAt !== null && Date.parse(task.dueAt) < today.getTime();
                          return (
                            <li key={row.id} className={task.dueAt ? "task-dated row hairline pad-row u-gap-sp-3" : "row hairline pad-row u-gap-sp-3"}>
                              <input type="checkbox" aria-label={t("funderDashboard.done", { title: task.title })} checked={false} onChange={async () => (await done.run(task)) && tasks.reload()} />
                              {task.subjectType === "application" && task.subjectId ? (
                                <Link to={`${base}/applications/${task.subjectId}`} className="grow text-ink-700">
                                  {task.title}
                                </Link>
                              ) : (
                                <span className="grow">{task.title}</span>
                              )}
                              {task.dueAt && <span className={overdue ? "small b text-dng" : "small muted"}>{overdue ? t("funderDashboard.overdue") : ""}{formatDate(task.dueAt)}</span>}
                            </li>
                          );
                        }
                        return (
                          <li key={row.id} className="row hairline pad-row u-gap-sp-3">
                            <span className="grow">{row.title}</span>
                            {row.kind === "approval" && (
                              <Link to={`${base}/approvals`} className="btn btn-sm btn-secondary">
                                {t("funderDashboard.reviewRequest")}
                              </Link>
                            )}
                            {row.kind === "award" && row.href && (
                              <Link to={row.href} className="btn btn-sm btn-secondary">
                                {t("funderDashboard.countersignAgreement")}
                              </Link>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                </div>

                <div className="stack-20 today-side">
                  <section className="card today-approvals" aria-labelledby="approvals-h">
                    <div className="card-h">
                      <h3 id="approvals-h">{t("funderDashboard.approvals")}</h3>
                      <Link to={`${base}/approvals`} className="small b">
                        {t("funderDashboard.allApprovals")}
                      </Link>
                    </div>
                    <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
                      {approvals.status === "error" && <ErrorBanner error={approvals.error} onRetry={approvals.reload} />}
                      {approvals.data?.length === 0 && <p className="muted small">{t("funderDashboard.noAgentRequestsAre")}</p>}
                      {approvals.data?.slice(0, 2).map((a) => (
                        <ApprovalCard
                          key={a.id}
                          approval={a}
                          base={base}
                          subjects={subjects}
                          onResolved={() => {
                            approvals.reload();
                            apps.reload();
                          }}
                        />
                      ))}
                    </div>
                  </section>

                  <section className="card today-alerts" aria-labelledby="alerts-h">
                    <div className="card-h">
                      <h3 id="alerts-h">{t("funderDashboard.payeeAlerts")}</h3>
                      <Link to={`${base}/payments/due`} className="small b">
                        {t("funderDashboard.payments")}
                      </Link>
                    </div>
                    <div className="card-b u-display-flex u-flex-direction-column u-gap-10px">
                      {alerts.status === "error" && <ErrorBanner error={alerts.error} onRetry={alerts.reload} />}
                      {alerts.data?.slice(0, 4).map((al, i) => {
                        const look = alertLook(al);
                        const wait = WAITS.has(al.kind);
                        return (
                          <div key={`${al.kind}-${i}`} className={look.blocks ? "alert-quiet alert-block" : "alert-quiet"} data-tone={al.tone} role="status">
                            <span className="bdg">
                              <look.icon className="ic" aria-hidden="true" />
                              {look.label}
                            </span>
                            <div className="grow">
                              <div className="t">{al.title}</div>
                              <div className="d">{al.detail}</div>
                              {wait || (!al.awardId && !al.recipientWorkspaceId) ? (
                                <p className="small">{t("funderDashboard.nothingToDo")}</p>
                              ) : al.awardId ? (
                                <Link to={`${base}/awards/${al.awardId}/payments`} className="small b">{t("funderDashboard.openThePayment")}</Link>
                              ) : (
                                <Link to={`${base}/grantees/${al.recipientWorkspaceId}`} className="small b">{t("funderDashboard.openTheGrantee")}</Link>
                              )}
                            </div>
                          </div>
                        );
                      })}
                      {alerts.data && !alerts.data.length && <p className="muted small">{t("funderDashboard.noHoldsDestinationChanges")}</p>}
                      {payments.data && (
                        <p className="small muted">
                          {facilitatedPayments ? t("funderDashboard.dueReadyBlocked", { amount: formatMinor(payments.data.totals.dueMinor), releasable: payments.data.totals.releasable, blocked: payments.data.totals.blocked }) : t("funderDashboard.dueToFix", { amount: formatMinor(payments.data.totals.dueMinor), blocked: payments.data.totals.blocked })}
                        </p>
                      )}
                    </div>
                  </section>

                  <section className="card today-activity" aria-labelledby="activity-h">
                    <div className="card-h">
                      <h3 id="activity-h">{t("funderDashboard.aroundTheFoundation")}</h3>
                      <Link to={`${base}/payments/ledger`} className="small b">
                        {t("funderDashboard.ledger")}
                      </Link>
                    </div>
                    <div className="card-b stack-12">
                      <DigestPrompt workspaceId={ws.id} digest="funder_activity" settingsTo="/notifications" />
                      {activity.status === "loading" && <Loading label={t("funderDashboard.loadingActivity")} />}
                      {activity.status === "error" && <ErrorBanner error={activity.error} onRetry={activity.reload} />}
                      {activity.data && <ActivityTimeline events={activity.data.items.slice(0, 6)} personName={(id) => person(id)?.name} personInitials={(id) => person(id)?.initials} when={(iso) => timeAgo(iso)} empty={t("funderDashboard.activityEmpty")} />}
                    </div>
                  </section>
                </div>
              </div>
            </>
          )}
        </main>
      </FunderShell>
    </>
  );
}
