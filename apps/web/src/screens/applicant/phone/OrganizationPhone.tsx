// SPDX-License-Identifier: AGPL-3.0-only
// The organization screen at phone width, as the 390px artboard draws it: an identity card with
// level and payee status, the profile as a stacked list with its source on every row, payee
// status with the change-control note, readiness, and who has access. Everything is read from
// Passport and edited there.
import { Link } from "react-router";
import { BadgeCheck, Check, CircleCheck, CircleDashed, CircleX, Clock, Landmark } from "lucide-react";
import type { ApplicantApi } from "../../../api/applicant.ts";
import { useApplicantMutation, useApplicantQuery } from "../../../api/applicantHooks.ts";
import { initialsOf } from "../../../api/client.ts";
import { usePassportFlags } from "../../../api/launchHooks.ts";
import { useWorkspace } from "../../../app/workspace.tsx";
import { Loaded, sourceLabel } from "../../../components/applicant.tsx";
import { PhoneShell } from "../../../components/PhoneShell.tsx";
import { LevelBadge } from "../../../components/status.tsx";
import { ErrorBanner, Notice } from "../../../components/ui.tsx";
import { formatDate, formatMinor } from "../../../lib/format.ts";
import { ConnectedAppsCard, LockerCard, RepresentativesCard } from "../organizationExtras.tsx";
import { VaultCard } from "../outside/keep.tsx";
import { t, useApplicantText } from "../i18n.ts";
import { readinessWords } from "../../../lib/readinessText.ts";

const load = async (api: ApplicantApi) => {
  const [org, readiness, consents] = await Promise.all([api.organization(), api.readiness(), api.consents()]);
  return { org, readiness, consents };
};

type Json = Record<string, unknown>;
const at = (obj: unknown, path: string): unknown => path.split(".").reduce<unknown>((o, k) => (o && typeof o === "object" ? (o as Json)[k] : undefined), obj);
const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : typeof v === "number" ? String(v) : null);
/** An IRS subsection's name, in the page's language. */
const irsSubsection = (code: string): string =>
  code === "03" ? t("organization.irs.c3") : code === "04" ? t("organization.irs.c4") : code === "06" ? t("organization.irs.c6") : t("organization.irs.other", { code });
const STATE = {
  pass: { cls: "rc-pass", icon: CircleCheck, get word() { return t("organization.state.pass"); } },
  fail: { cls: "rc-fail", icon: CircleX, get word() { return t("organization.state.fail"); } },
  unknown: { cls: "rc-unk", icon: CircleDashed, get word() { return t("organization.state.unknown"); } },
};
const BASIS: Record<string, string> = {
  get application() { return t("organizationPhone.basis.application"); },
  get passport_grant() { return t("teamAccess.basis.passport"); },
  get shared_submission() { return t("organizationPhone.basis.shared"); },
  get funder_share() { return t("organizationPhone.basis.funderShare"); },
};

function Row({ label, value, source, last = false }: { label: string; value: string | null; source: string; last?: boolean }) {
  return (
    <div className="u-padding-sp-3-sp-4 u-display-flex u-flex-direction-column u-gap-sp-1" style={{ ...(last ? {} : { borderBottom: "1px solid var(--og-gray-100)" }) }}>
      <dt className="row small muted u-gap-sp-2 u-flex-wrap-wrap">
        {label}
        {value !== null && (
          <span className="prov prov-passport">
            <BadgeCheck className="ic" aria-hidden="true" />
            {source}
          </span>
        )}
      </dt>
      <dd className="u-margin-0 fs-lg u-word-break-break-word">{value ?? <span className="muted">{t("organizationPhone.notSet")}</span>}</dd>
    </div>
  );
}

export default function OrganizationPhone() {
  useApplicantText();
  const ws = useWorkspace("applicant");
  const passportFlags = usePassportFlags();
  const base = `/w/${ws.handle}`;
  const query = useApplicantQuery(load, [ws.id]);
  const refresh = useApplicantMutation((api) => api.refreshOrganization());
  return (
    <>
      <title>{t("organization.pageTitle", { workspace: ws.name })}</title>
      <PhoneShell title={t("organizationPhone.organization")} active="Organization">
        <main className="main u-flex-1">
          <Loaded query={query} label={t("organizationPhone.loadingYourPassportRecord")}>
            {({ org, readiness, consents }) => {
              const o = org.organization as unknown as Json | null;
              const profile = (org.profile ?? {}) as Json;
              const src = (path: string) => (org.profileSources[path] ? t("organization.fromPassportVia", { source: sourceLabel(org.profileSources[path]) }) : t("organization.fromPassport"));
              const address = [at(o, "addresses.primary.street1"), at(o, "addresses.primary.city"), at(o, "addresses.primary.stateOrProvince"), at(o, "addresses.primary.postalCode")].map(text).filter(Boolean).join(", ") || null;
              const subsection = text(at(profile, "commonApp.irs.subsection"));
              const budget = at(profile, "commonApp.financials.budget");
              const payee = readiness.checks.find((c) => c.key === "payee_verified");
              const active = consents.filter((c) => !c.revokedAt);
              const done = readiness.summary.pass;
              const total = readiness.checks.length || 1;
              return (
                <>
                  <div className="card u-padding-sp-4 u-display-flex u-flex-direction-column u-gap-sp-3">
                    <div className="row u-gap-sp-3 u-align-items-flex-start">
                      <span className="av av-xl av-t" aria-hidden="true">
                        {initialsOf(org.displayName)}
                      </span>
                      <div className="grow u-min-width-0">
                        <h2 className="fs-2xl u-line-height-1-25">{org.displayName}</h2>
                        <div className="row wrap u-gap-6px u-margin-top-6px">
                          <LevelBadge level={org.level} />
                          {payee?.state === "pass" && (
                            <span className="pay pay-active">
                              <Check className="ic" aria-hidden="true" />
                              {t("organizationPhone.payeeActive")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="mtr">
                      <div className="lbls">
                        <span>{t("organizationPhone.passportReadiness")}</span>
                        <b>{t("organizationPhone.doneOf", { done, total })}</b>
                      </div>
                      <div className="track" role="img" aria-label={t("organizationPhone.checksPass", { done, total })}>
                        <div className="fill" style={{ width: `${Math.round((done / total) * 100)}%` }}></div>
                      </div>
                    </div>
                    <p className="small muted">{t("organizationPhone.everythingHereIsReadFromYour")}</p>
                    {org.linked && (
                      <button
                        className="btn btn-secondary btn-lg btn-block"
                        type="button"
                        disabled={refresh.state === "saving"}
                        onClick={async () => {
                          const next = await refresh.run();
                          if (next) query.set({ org: next, readiness, consents });
                        }}
                      >
                        {refresh.state === "saving" ? t("organizationPhone.refreshing") : t("organizationPhone.refreshFromPassport")}
                      </button>
                    )}
                  </div>
                  {refresh.error ? <ErrorBanner error={refresh.error} title={t("organizationPhone.passportCouldNotBeRead")} /> : null}
                  {!org.linked && (
                    <Notice tone="info" title={t("organizationPhone.notVerifiedThisWorkspaceIsNot")}>
                      {t.rich("organization.selfDeclaredNote", { link: (chunks) => <Link to={`/w/${ws.handle}/settings#organization-details`}>{chunks}</Link> })}
                      {passportFlags.linking && (
                        <>
                          {" "}
                          {t.rich("organization.continueNote", { link: (chunks) => <Link to="/onboarding/applicant">{chunks}</Link> })}
                        </>
                      )}
                    </Notice>
                  )}

                  <section className="card" aria-labelledby="prof-h">
                    <div className="card-h u-padding-14px-sp-4">
                      <h3 className="fs-lg" id="prof-h">
                        {t("organizationPhone.profile")}
                      </h3>
                      {org.editUrl && (
                        <a href={org.editUrl} className="small b">
                          {t("organizationPhone.editInPassport")}
                        </a>
                      )}
                    </div>
                    <dl className="u-margin-0 u-display-flex u-flex-direction-column">
                      <Row label={t("organizationPhone.legalName")} value={text(at(o, "name")) ?? org.displayName} source={t("organization.fromPassport")} />
                      <Row label={t("organizationPhone.taxStatus")} value={subsection ? irsSubsection(subsection) : null} source={src("/commonApp/irs/subsection")} />
                      <Row label="EIN" value={text(at(o, "identifiers.org:us:ein.id"))} source={t("organization.fromPassport")} />
                      <Row label={t("organizationPhone.mailingAddress")} value={address} source={t("organization.fromPassport")} />
                      <Row label={t("organizationPhone.website")} value={text(at(o, "socials.website"))} source={t("organization.fromPassport")} />
                      <Row label={t("organizationPhone.annualOperatingBudget")} value={typeof budget === "number" ? formatMinor(Math.round(budget * 100)) : null} source={src("/commonApp/financials/budget")} />
                      <Row label={t("organizationPhone.mission")} value={text(at(o, "mission"))} source={t("organization.fromPassport")} last />
                    </dl>
                  </section>

                  <section className="card" aria-labelledby="payee-h">
                    <div className="card-h u-padding-14px-sp-4">
                      <h3 className="fs-lg" id="payee-h">
                        {t("organizationPhone.payeeStatus")}
                      </h3>
                      {payee?.state === "pass" ? (
                        <span className="pay pay-active">
                          <Check className="ic" aria-hidden="true" />
                          {t("organizationPhone.active")}
                        </span>
                      ) : (
                        <span className="pay pay-none">
                          <Clock className="ic" aria-hidden="true" />
                          {payee?.state === "unknown" ? t("organizationPhone.unknown") : t("organizationPhone.notVerified")}
                        </span>
                      )}
                    </div>
                    <div className="card-b u-padding-sp-3-sp-4-sp-4 u-display-flex u-flex-direction-column u-gap-10px">
                      <div className="row u-gap-10px">
                        <Landmark className="ic ic-md u-color-og-teal-dark" aria-hidden="true" />
                        <div>
                          <div className="b fs-lg">
                            {payee?.reason ?? t("organizationPhone.verifyAPayoutDestinationInPassport")}
                          </div>
                          <div className="small muted">{t("organizationPhone.theDestinationItselfIsShownAnd")}</div>
                        </div>
                      </div>
                      <div className="bnr bnr-neu u-padding-10px-sp-3">
                        <Clock className="ic" aria-hidden="true" />
                        <div>
                          <div className="t fs-md">
                            {t("organizationPhone.changeControl")}
                          </div>
                          <div className="d fs-sm">
                            {t("organizationPhone.destinationChangesAreMadeInPassport")}
                          </div>
                        </div>
                      </div>
                      {org.editUrl && (
                        <a href={org.editUrl} className="btn btn-secondary btn-lg btn-block">
                          {t("organizationPhone.manageDestinationInPassport")}
                        </a>
                      )}
                    </div>
                  </section>

                  <section className="card" aria-labelledby="ready-h">
                    <div className="card-h u-padding-14px-sp-4">
                      <h3 className="fs-lg" id="ready-h">
                        {t("organizationPhone.readiness")}
                      </h3>
                      <span className="small muted">{org.syncedAt ? t("organizationPhone.syncedOn", { date: formatDate(org.syncedAt) }) : t("organizationPhone.notSynced")}</span>
                    </div>
                    <ul className="rc u-padding-sp-1-sp-4-sp-3 fs-lg">
                      {readiness.checks.map((c, i) => {
                        const look = STATE[c.state];
                        return (
                          <li key={c.key} className={`rc-row ${look.cls}`} style={i === 0 ? { borderTop: 0 } : undefined}>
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
                  </section>

                  <section className="card" aria-labelledby="access-h">
                    <div className="card-h u-padding-14px-sp-4">
                      <h3 className="fs-lg" id="access-h">
                        {t("organizationPhone.whoHasAccess")}
                      </h3>
                      <Link to={`${base}/team`} className="small b">
                        {t("organizationPhone.manage")}
                      </Link>
                    </div>
                    {active.length === 0 ? (
                      <p className="small muted u-padding-sp-3-sp-4-sp-4">
                        {t("organizationPhone.noFunderCanReadYourRecord")}
                      </p>
                    ) : (
                      <ul className="u-display-flex u-flex-direction-column">
                        {active.map((c, i) => (
                          <li key={c.id} className="row u-padding-sp-3-sp-4 u-gap-sp-3 u-min-height-sp-14" style={{
            ...(i < active.length - 1 ? { borderBottom: "1px solid var(--og-gray-100)" } : {}),
          }}>
                            <div className="grow">
                              <div className="b fs-lg">
                                {c.funder.name ?? t("organizationPhone.funder")}
                              </div>
                              <div className="small muted">
                                {BASIS[c.basis] ?? c.basis} · {t("organizationPhone.since", { date: formatDate(c.grantedAt) })}
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                  <VaultCard base={base} />
                  <LockerCard editUrl={org.editUrl} />
                  <ConnectedAppsCard sources={(org.profileSources ?? {}) as Record<string, unknown>} editUrl={org.editUrl} />
                  <RepresentativesCard editUrl={org.editUrl} />
                </>
              );
            }}
          </Loaded>
        </main>
      </PhoneShell>
    </>
  );
}
