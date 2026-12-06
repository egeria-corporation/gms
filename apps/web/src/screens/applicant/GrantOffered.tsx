// SPDX-License-Identifier: AGPL-3.0-only
// Awarded funding: every award on record, and for the open one the offer, acceptance and the grant
// agreement with click-to-sign. Signing is a human gate: the Sign button needs the typed legal
// name and the attestation, and the server refuses agent tokens.
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Award as AwardIcon, Check, Clock, Globe, Hash, Lock, Mail, PenLine, User, X } from "lucide-react";
import type { Agreement, ApplicantApi, Award, AwardDetail } from "../../api/applicant.ts";
import { useApplicantMutation, useApplicantQuery } from "../../api/applicantHooks.ts";
import { useLaunchQuery } from "../../api/launchHooks.ts";
import { minorOf } from "../../api/outside.ts";
import type { OutsideAward } from "../../api/writeKeep.ts";
import { useWKQuery } from "../../api/writeKeepHooks.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { applicantAccess } from "../../lib/roles.ts";
import { accentOf, FunderChip, isNotFound, Loaded } from "../../components/applicant.tsx";
import { Dialog } from "../../components/Dialog.tsx";
import { NotFound } from "../../components/NotFound.tsx";
import { ApplicantShell } from "../../components/shells.tsx";
import { type JourneyStage } from "../../components/JourneyTimeline.tsx";
import { Moment } from "../../components/Moment.tsx";
import { StatusBadge, statusLook } from "../../components/status.tsx";
import { DataTable, EmptyState, ErrorBanner, fillRequiredLabel, type Column } from "../../components/ui.tsx";
import { formatDate, formatMinor } from "../../lib/format.ts";
import { BeforeYouSign, GrantDocuments, GrantMessages } from "./grantExtras.tsx";
import { t, useApplicantText } from "./i18n.ts";

interface GrantsData {
  awards: Award[];
  award: AwardDetail | null;
  agreement: Agreement | null;
}

async function load(api: ApplicantApi, awardId: string | undefined): Promise<GrantsData> {
  const awards = await api.awards();
  const id = awardId ?? awards.find((w) => w.status === "offered" || w.status === "accepted")?.id ?? awards[0]?.id;
  const award = id ? await api.award(id) : null;
  const agreement = award?.agreement ? await api.agreement(award.agreement.id) : null;
  return { awards, award, agreement };
}

/** One row of Awarded funding: an award on this GMS, or one the organization records from a funder elsewhere. */
type GrantRow = { kind: "gms"; key: string; w: Award } | { kind: "outside"; key: string; o: OutsideAward };
const rowFunder = (r: GrantRow) => (r.kind === "gms" ? r.w.funder.name : r.o.funderName);
const rowTitle = (r: GrantRow) => (r.kind === "gms" ? r.w.title : r.o.title);
const rowAwarded = (r: GrantRow) => (r.kind === "gms" ? r.w.awardedAmountMinor : minorOf(r.o.awardedAmount));
const rowReceived = (r: GrantRow) => (r.kind === "gms" ? (r.w.disbursedAmountMinor ?? 0) : (minorOf(r.o.receivedAmount) ?? 0));
const rowCurrency = (r: GrantRow) => (r.kind === "gms" ? r.w.currency : (r.o.awardedAmount?.currency ?? "USD"));

const AGREEMENT_STEPS = ["draft", "sent", "signed_by_grantee", "countersigned", "executed"] as const;
/** Each step's name, as the agreement's status badge reads it. */
const agreementStepLabel = (s: (typeof AGREEMENT_STEPS)[number]) => statusLook("agreement", s).label;
const period = (keyDates: Record<string, unknown>) => {
  const p = keyDates.periodOfPerformance as { startDate?: string; endDate?: string } | undefined;
  return p?.startDate && p.endDate ? `${formatDate(p.startDate)} – ${formatDate(p.endDate)}` : null;
};
const shortHash = (h: string | null | undefined) => (h ? `${h.slice(0, 4)}…${h.slice(-4)}` : "—");

function SignDialog({ award, agreement, open, onClose, onSigned }: { award: AwardDetail; agreement: Agreement; open: boolean; onClose: () => void; onSigned: (a: Agreement) => void }) {
  const ws = useWorkspace("applicant");
  const [name, setName] = useState("");
  const reps = useLaunchQuery((api) => api.representatives(), []);
  const verified = reps.data?.state === "ok" ? reps.data.items.filter((r) => r.verified).map((r) => r.name) : [];
  const [attest, setAttest] = useState(false);
  const sign = useApplicantMutation((api) => api.signAgreement(agreement.id, { name: name.trim(), attest: true, ...(agreement.documentSha256 ? { documentSha256: agreement.documentSha256 } : {}) }));
  return (
    <Dialog open={open} onClose={onClose} labelledBy="sign-title" size="lg">
      <div className="hd">
        <div>
          <h2 className="fs-2xl" id="sign-title">
            {t("grantOffered.signTheGrantAgreement")}
          </h2>
          <p className="small muted u-margin-top-sp-1">
            {award.funder.name} · {award.title} · {formatMinor(award.awardedAmountMinor, award.currency)}
          </p>
        </div>
        <button className="iconbtn" type="button" aria-label={t("grantOffered.close")} onClick={onClose}>
          <X className="ic ic-md" aria-hidden="true" />
        </button>
      </div>
      <div className="bd u-display-grid u-grid-template-columns-minmax-0-1-2fr-minmax-0-1fr u-gap-sp-5">
        <div className="u-display-flex u-flex-direction-column u-gap-sp-2">
          <span className="eyebrow">{t("grantOffered.document")}</span>
          <div className="card u-padding-sp-4-18px fs-md u-line-height-1-6 u-display-flex u-flex-direction-column u-gap-sp-2">
            <div className="b u-font-family-font-display fs-lg">
              {t("grantOffered.agreementTitle", { title: award.title })}
            </div>
            <p>
              {period(award.keyDates)
                ? t("grantOffered.betweenPeriod", { funder: award.funder.name, recipient: award.recipient?.name ?? ws.name, amount: formatMinor(award.awardedAmountMinor, award.currency), period: period(award.keyDates) })
                : t("grantOffered.between", { funder: award.funder.name, recipient: award.recipient?.name ?? ws.name, amount: formatMinor(award.awardedAmountMinor, award.currency) })}
            </p>
            <p className="small muted">{t("grantOffered.readTheFullAgreementBeforeSigning")}</p>
          </div>
          <div className="row small muted u-gap-6px u-flex-wrap-wrap">
            <Hash className="ic" aria-hidden="true" />
            {t("grantOffered.documentHash")} <samp className="mono">sha256 {shortHash(agreement.documentSha256)}</samp> · {t("grantOffered.versionN", { version: String(agreement.version) })}
          </div>
        </div>
        <div className="u-display-flex u-flex-direction-column u-gap-sp-3">
          <div className="fld">
            <label className="lbl" htmlFor="sign-name">
              {t("grantOffered.typeYourFullLegalName")}
            </label>
            <input className="inp u-font-family-font-emphasis u-font-style-italic fs-2xl u-height-sp-12" id="sign-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            <span className="help">{verified.length > 0 ? t("grantOffered.signingVerified", { names: verified.join(", ") }) : t("grantOffered.signingIsForAWorkspaceAdmin")}</span>
          </div>
          <label className="cb u-cursor-pointer">
            <input className="u-width-18px u-height-18px u-margin-top-2px" type="checkbox" checked={attest} onChange={(e) => setAttest(e.target.checked)} />
            <span>
              {t("grantOffered.authorized", { organization: award.recipient?.name ?? ws.name })}
            </span>
          </label>
          <div className="card u-padding-sp-3-14px u-display-flex u-flex-direction-column u-gap-6px fs-md">
            <span className="eyebrow">{t("grantOffered.whatIsRecorded")}</span>
            <span className="row u-gap-sp-2">
              <User className="ic" aria-hidden="true" />
              {t("grantOffered.typedName")}
              {name.trim() ? ` · ${name.trim()}` : ""}
            </span>
            <span className="row u-gap-sp-2">
              <Clock className="ic" aria-hidden="true" />
              {t("grantOffered.timeOfSigningUtc")}
            </span>
            <span className="row u-gap-sp-2">
              <Globe className="ic" aria-hidden="true" />
              {t("grantOffered.ipAddressOfThisSession")}
            </span>
            <span className="row u-gap-sp-2">
              <Hash className="ic" aria-hidden="true" />
              {t("grantOffered.documentHash")} · <samp>sha256 {shortHash(agreement.documentSha256)}</samp>
            </span>
          </div>
          <div className="notice u-align-items-flex-start">
            <Lock className="ic" aria-hidden="true" />
            {t("grantOffered.signingIsAHumanGateA")}
          </div>
          {sign.error ? <ErrorBanner error={sign.error} title={t("grantOffered.theAgreementWasNotSigned")} /> : null}
        </div>
      </div>
      <div className="ft">
        <button className="btn btn-secondary" type="button" onClick={onClose}>
          {t("grantOffered.cancel")}
        </button>
        <button
          className="btn btn-primary btn-lg"
          type="button"
          disabled={!name.trim() || !attest || sign.state === "saving"}
          title={!name.trim() || !attest ? fillRequiredLabel() : undefined}
          onClick={async () => {
            const signed = await sign.run();
            if (signed) onSigned(signed);
          }}
        >
          <PenLine className="ic" aria-hidden="true" />
          {sign.state === "saving" ? t("grantOffered.signing") : t("grantOffered.signAgreement")}
        </button>
      </div>
    </Dialog>
  );
}

export default function GrantOffered() {
  useApplicantText();
  const ws = useWorkspace("applicant");
  const base = `/w/${ws.handle}`;
  const navigate = useNavigate();
  const { awardId } = useParams();
  const query = useApplicantQuery((api) => load(api, awardId), [awardId, ws.id]);
  // Awards from funders outside this GMS, listed beside the built-in ones (v1.7).
  const outside = useWKQuery((api) => api.outsideAwards().catch(() => [] as OutsideAward[]), [ws.id]);
  const outsideAwards = outside.status === "ready" ? outside.data : [];
  const [signing, setSigning] = useState(false);
  // Where Passport lists verified representatives, the person accepting types their legal name and it must match one.
  const reps = useLaunchQuery((api) => api.representatives(), [ws.id]);
  const verified = reps.data?.state === "ok" ? reps.data.items.filter((r) => r.verified).map((r) => r.name) : [];
  const canAccept = applicantAccess(ws.member.role).awards;
  const [acceptName, setAcceptName] = useState("");
  const accept = useApplicantMutation((api, id: string) => api.acceptAward(id, acceptName.trim() || undefined));
  if (query.status === "error" && isNotFound(query.error)) return <NotFound />;

  return (
    <>
      <title>{t("grantOffered.pageTitle", { workspace: ws.name })}</title>
      <ApplicantShell active="Awarded funding">
        <main className="main">
          <Loaded query={query} label={t("grantOffered.loadingYourGrants")}>
            {({ awards, award, agreement }) => {
              const rows: GrantRow[] = [...awards.map((w): GrantRow => ({ kind: "gms", key: `gms:${w.id}`, w })), ...outsideAwards.map((o): GrantRow => ({ kind: "outside", key: `outside:${o.id}`, o }))];
              const total = rows.reduce((n, r) => n + (rowAwarded(r) ?? 0), 0);
              const received = rows.reduce((n, r) => n + rowReceived(r), 0);
              const columns: Column<GrantRow>[] = [
                { key: "funder", header: t("grantOffered.col.funder"), cell: (r) => (r.kind === "gms" ? <FunderChip name={r.w.funder.name} accent={accentOf(r.w.funder.brand)} /> : <FunderChip name={r.o.funderName} accent={accentOf(undefined)} />), sort: rowFunder },
                {
                  key: "title",
                  header: t("grantOffered.col.title"),
                  sort: rowTitle,
                  cell: (r) => (
                    <div className="ent">
                      <Link to={r.kind === "gms" ? `${base}/grants/${r.w.id}/offer` : `${base}/grants/outside/${r.o.id}`} className="nm">
                        {rowTitle(r)}
                      </Link>
                      <span className="small">
                        <span className="tag">{r.kind === "gms" ? t("grantOffered.onThisGms") : t("grantOffered.outsideAward")}</span>
                      </span>
                    </div>
                  ),
                },
                { key: "awarded", header: t("grantOffered.awarded"), numeric: true, cell: (r) => formatMinor(rowAwarded(r), rowCurrency(r)), sort: rowAwarded },
                { key: "received", header: t("grantOffered.col.received"), numeric: true, cell: (r) => formatMinor(rowReceived(r), rowCurrency(r)), sort: rowReceived },
                { key: "remaining", header: t("grantOffered.remaining"), numeric: true, cell: (r) => formatMinor((rowAwarded(r) ?? 0) - rowReceived(r), rowCurrency(r)) },
                {
                  key: "status",
                  header: t("grantOffered.col.status"),
                  cell: (r) =>
                    r.kind === "gms" ? (
                      <StatusBadge kind="award" status={r.w.status} />
                    ) : (
                      <span className="u-display-flex u-flex-direction-column u-align-items-flex-start u-gap-2px">
                        <StatusBadge kind="outside" status="awarded" label={r.o.closedOutAt ? t("grantOffered.closedOut") : undefined} />
                        {r.o.nextDue && !r.o.closedOutAt && (
                          <span className="small muted u-white-space-normal u-max-width-220px">
                            {t("grantOffered.next", { title: r.o.nextDue.title, date: formatDate(r.o.nextDue.dueOn) })}
                          </span>
                        )}
                      </span>
                    ),
                },
              ];
              const step = agreement ? AGREEMENT_STEPS.indexOf(agreement.status as (typeof AGREEMENT_STEPS)[number]) : -1;
              const first = award?.tranches.find((tr) => tr.seq === 1);
              const executed = agreement?.status === "executed";
              const remaining: JourneyStage[] = executed || !agreement ? [] : AGREEMENT_STEPS.slice(step + 1).map((s) => ({ key: s, label: agreementStepLabel(s), state: "upcoming" }));
              const moment = !award ? null : executed && agreement ? { id: `executed:${agreement.id}`, title: t("moment.executed"), next: remaining } : award.status === "offered" ? { id: `offered:${award.id}`, title: t("moment.offered"), next: remaining } : null;
              return (
                <>
                  {moment && <Moment id={moment.id} openWhen title={moment.title} closeLabel={t("moment.close")} nextLabel={t("confirmation.whatHappensNext")} next={moment.next} />}
                  <div className="ph">
                    <div>
                      <h1>{t("grantOffered.awardedFunding")}</h1>
                      <div className="meta">
                        <span>
                          {t("grantOffered.summary", { count: rows.length, awarded: formatMinor(total), received: formatMinor(received) })}
                        </span>
                        <span aria-hidden="true">·</span>
                        <Link to={`${base}/summary`}>{t("grantOffered.fundingSummary")}</Link>
                      </div>
                    </div>
                  </div>

                  <DataTable
                    label={t("grantOffered.grants")}
                    columns={columns}
                    rows={rows}
                    rowKey={(r) => r.key}
                    selectedKey={award ? `gms:${award.id}` : null}
                    empty={
                      <EmptyState icon={AwardIcon} title={t("grantOffered.noGrantsYet")}>
                        {t("grantOffered.anAwardAppearsHereWhenA")}
                      </EmptyState>
                    }
                  />

                  {award && (
                    <>
                      <div className="card u-padding-18px-22px u-display-flex u-flex-direction-column u-gap-14px">
                        <div className="row u-gap-14px u-flex-wrap-wrap">
                          <FunderChip name={award.funder.name} accent={accentOf(award.funder.brand)} />
                          <h2 className="fs-2xl">{award.title}</h2>
                          <StatusBadge kind="award" status={award.status} large />
                          <span className="small muted u-margin-left-auto">
                            {t("grantOffered.awardWord")} <span className="mono">{award.id}</span>
                            {period(award.keyDates) ? ` · ${t("grantOffered.period", { period: period(award.keyDates) })}` : ""}
                          </span>
                        </div>
                        <div className="amounts u-flex-wrap-wrap">
                          <div>
                            <div className="stat-l">{t("grantOffered.awarded")}</div>
                            <div className="stat-v">{formatMinor(award.awardedAmountMinor, award.currency)}</div>
                          </div>
                          <div>
                            <div className="stat-l">{t("grantOffered.disbursed")}</div>
                            <div className="stat-v">{formatMinor(award.disbursedAmountMinor ?? 0, award.currency)}</div>
                          </div>
                          <div>
                            <div className="stat-l">{t("grantOffered.remaining")}</div>
                            <div className="stat-v">{formatMinor((award.awardedAmountMinor ?? 0) - (award.disbursedAmountMinor ?? 0), award.currency)}</div>
                          </div>
                        </div>
                        {accept.error ? <ErrorBanner error={accept.error} title={t("grantOffered.theAwardWasNotAccepted")} /> : null}
                        {award.status === "offered" && canAccept && verified.length > 0 && (
                          <div className="fld u-max-width-460px">
                            <label className="lbl" htmlFor="accept-name">
                              {t("grantOffered.yourFullLegalName")}
                            </label>
                            <input className="inp" id="accept-name" value={acceptName} onChange={(e) => setAcceptName(e.target.value)} autoComplete="name" aria-describedby="accept-name-help" />
                            <span className="help" id="accept-name-help">
                              {t("grantOffered.acceptingVerified", { names: verified.join(", ") })}
                            </span>
                          </div>
                        )}
                        {award.status === "offered" && (
                          <div className="bnr bnr-info">
                            <Mail className="ic" aria-hidden="true" />
                            <div>
                              <div className="t">
                                {t("grantOffered.offeredOn", { funder: award.funder.name, date: formatDate(award.createdAt) })}
                              </div>
                              <div className="d">
                                {t("grantOffered.acceptingOpens")}
                                {first ? ` ${t("grantOffered.firstTranche", { amount: formatMinor(first.amountMinor, first.currency) })}` : ""}
                              </div>
                            </div>
                            {canAccept ? (
                            <button
                              className="btn btn-primary act"
                              type="button"
                              disabled={accept.state === "saving" || (verified.length > 0 && acceptName.trim().length < 2)}
                              title={verified.length > 0 && acceptName.trim().length < 2 ? fillRequiredLabel() : undefined}
                              onClick={async () => {
                                const next = await accept.run(award.id);
                                if (next) query.set({ awards: awards.map((w) => (w.id === next.id ? { ...w, status: next.status } : w)), award: next, agreement });
                              }}
                            >
                              {accept.state === "saving" ? t("grantOffered.accepting") : t("grantOffered.acceptAward")}
                            </button>
                            ) : (
                              <p className="small muted act">{t("access.cannotChangeAward")}</p>
                            )}
                          </div>
                        )}
                        <div className="row u-gap-14px u-flex-wrap-wrap">
                          <Link to={`${base}/grants/${award.id}`} className="small b">
                            {t("grantOffered.paymentsAndSchedule")}
                          </Link>
                          <Link to={`${base}/reports`} className="small b">
                            {t("grantOffered.reports")}
                          </Link>
                        </div>
                      </div>

                      <section className="card" aria-labelledby="agr-h">
                        <div className="card-h">
                          <div>
                            <h2 className="fs-xl" id="agr-h">
                              {t("grantOffered.grantAgreement")}
                            </h2>
                            {agreement && (
                              <p className="small muted">
                                {award.funder.name} · {t("grantOffered.versionN", { version: String(agreement.version) })} · {t("grantOffered.generatedOn", { date: formatDate(agreement.createdAt) })}
                              </p>
                            )}
                          </div>
                          {agreement && <StatusBadge kind="agreement" status={agreement.status} />}
                        </div>
                        <div className="card-b u-display-flex u-flex-direction-column u-gap-14px">
                          {!agreement ? (
                            <p className="muted">{t("grantOffered.noAgreement", { funder: award.funder.name })}</p>
                          ) : (
                            <>
                              <ol className="stp u-flex-wrap-wrap u-row-gap-sp-2" aria-label={t("grantOffered.agreementStatus")}>
                                {AGREEMENT_STEPS.map((s, i) => (
                                  <li className="u-display-contents" key={s}>
                                    {i > 0 && <span className={i <= step ? "ln done" : "ln"} aria-hidden="true"></span>}
                                    <div className={i < step || (i === step && s === "executed") ? "s done" : i === step ? "s on" : "s"} aria-current={i === step ? "step" : undefined}>
                                      <span className="n">{i < step ? <Check className="ic ic-sm" aria-hidden="true" /> : i + 1}</span>
                                      {agreementStepLabel(s)}
                                    </div>
                                  </li>
                                ))}
                              </ol>
                              <div className="row small muted u-gap-6px u-flex-wrap-wrap">
                                <Hash className="ic" aria-hidden="true" />
                                {t("grantOffered.documentHash")} <samp className="mono">sha256 {shortHash(agreement.documentSha256)}</samp>
                                {agreement.granteeSignature && <span>· {t("grantOffered.signedBy", { name: agreement.granteeSignature.name, date: formatDate(agreement.granteeSignature.at) })}</span>}
                                {agreement.funderSignature && <span>· {t("grantOffered.countersignedBy", { name: agreement.funderSignature.name, date: formatDate(agreement.funderSignature.at) })}</span>}
                              </div>
                              {agreement.status === "sent" && award.status === "offered" && <p className="small muted">{t("grantOffered.acceptTheAwardToSignThe")}</p>}
                              {agreement.status === "sent" && (canAccept ? (
                                <button className="btn btn-primary btn-lg u-align-self-flex-start" type="button" aria-haspopup="dialog" onClick={() => setSigning(true)}>
                                  <PenLine className="ic" aria-hidden="true" />
                                  {t("grantOffered.reviewAndSign")}
                                </button>
                              ) : (
                                <p className="small muted">{t("access.cannotChangeAward")}</p>
                              ))}
                              {agreement.status === "signed_by_grantee" && <p className="small muted">{t("grantOffered.waitingCountersign", { funder: award.funder.name })}</p>}
                            </>
                          )}
                        </div>
                      </section>

                      <div className="u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-sp-5 u-align-items-start">
                        <BeforeYouSign award={award} />
                        <GrantDocuments award={award} base={base} />
                      </div>
                      <GrantMessages award={award} />

                      {agreement && (
                        <SignDialog
                          award={award}
                          agreement={agreement}
                          open={signing}
                          onClose={() => setSigning(false)}
                          onSigned={(signed) => {
                            setSigning(false);
                            query.set({ awards, award: { ...award, agreement: award.agreement ? { ...award.agreement, status: signed.status, granteeSignedAt: signed.granteeSignedAt } : null }, agreement: signed });
                            navigate(`${base}/grants/${award.id}/offer`, { replace: true });
                          }}
                        />
                      )}
                    </>
                  )}
                </>
              );
            }}
          </Loaded>
        </main>
      </ApplicantShell>
    </>
  );
}
