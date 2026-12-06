// SPDX-License-Identifier: AGPL-3.0-only
// `/f/:handle` — a funder's public front door: brand, mission and published opportunities.
// Everything here comes from `GET /gms/public/funders/{handle}` (published fields only).
import { Link, useParams } from "react-router";
import { ArrowRight, Calendar, CircleMinus, Clock, Globe, RefreshCw, ShieldCheck, ShieldOff } from "lucide-react";
import { ApiError } from "../../api/client.ts";
import { useAwardSharingQuery } from "../../api/awardSharingHooks.ts";
import { useApiQuery } from "../../api/hooks.ts";
import type { PublicOpportunityCard } from "../../api/types.ts";
import { NotFound } from "../../components/NotFound.tsx";
import { ErrorBanner } from "../../components/ui.tsx";
import { applicantTypeLabel, daysUntil, formatAwardCount, formatAwardRange, formatDate } from "../../lib/format.ts";
import { PublicFrame, PublicState } from "./PublicFrame.tsx";
import { FunderExtras, UnverifiedFunderBanner } from "./publicExtras.tsx";

import { translator } from "../../i18n/index.tsx";

const tr = translator("public");
/** The badge on an opportunity card: how long it stays open, in words. */
export function DeadlineBadge({ opp, now = new Date() }: { opp: Pick<PublicOpportunityCard, "status" | "keyDates">; now?: Date }) {
  const close = opp.keyDates.closeDate?.date;
  const days = daysUntil(close, now);
  if (opp.status === "closed") {
    return (
      <span className="bdg bdg-done">
        <CircleMinus className="ic" aria-hidden="true" />
        {tr("funderPage.closed")}
      </span>
    );
  }
  if (opp.status === "forecasted") {
    return (
      <span className="bdg bdg-neutral">
        <Calendar className="ic" aria-hidden="true" />
        {opp.keyDates.postDate?.date ? tr("funderPage.opens", { date: formatDate(opp.keyDates.postDate.date) }) : tr("funderPage.forecasted")}
      </span>
    );
  }
  if (days === null) {
    return (
      <span className="bdg bdg-info">
        <RefreshCw className="ic" aria-hidden="true" />
        {tr("funderPage.rolling")}
      </span>
    );
  }
  return (
    <span className={days <= 7 ? "bdg bdg-warn" : "bdg bdg-ok"}>
      <Clock className="ic" aria-hidden="true" />
      {days < 0 ? tr("funderPage.closing") : days === 0 ? tr("funderPage.closesToday") : tr("funderPage.closesInDays", { days })}
    </span>
  );
}

export function OpportunityCard({ handle, opp }: { handle: string; opp: PublicOpportunityCard }) {
  const to = `/f/${handle}/o/${opp.slug}`;
  const close = opp.keyDates.closeDate;
  const count = formatAwardCount(opp.funding);
  return (
    <article className="oc">
      <div>
        <DeadlineBadge opp={opp} />
      </div>
      <h3>{opp.title}</h3>
      <div className="amt">{formatAwardRange(opp.funding)}</div>
      <div className="meta">
        <span>{close?.date ? `${close.name} ${formatDate(close.date)}` : (opp.funding.details ?? tr("funderPage.noFixedDeadline"))}</span>
        {count && (
          <>
            <span>·</span>
            <span>{count}</span>
          </>
        )}
      </div>
      <p className="fs-lg text-ink-500">{opp.description}</p>
      <div className="u-display-flex u-gap-6px u-flex-wrap-wrap">
        {opp.acceptedApplicantTypes.map((t) => (
          <span className="tag" key={t}>
            {applicantTypeLabel(t)}
          </span>
        ))}
      </div>
      <div className="u-display-flex u-align-items-center u-justify-content-space-between u-gap-sp-3 u-margin-top-6px">
        {opp.acceptingApplications === true ? (
          <Link to={to} className="btn btn-tenant" aria-label={tr("funderPage.applyTo", { title: opp.title })}>
            {tr("funderPage.apply")} <ArrowRight className="ic" aria-hidden="true" />
          </Link>
        ) : (
          // Open, but no competition is taking applications yet (or an older server): no Apply.
          <Link to={to} className="btn btn-secondary" aria-label={tr("funderPage.viewDetailsOf", { title: opp.title })}>
            {tr("funderPage.viewDetails")} <ArrowRight className="ic" aria-hidden="true" />
          </Link>
        )}
      </div>
    </article>
  );
}

export default function FunderPage() {
  const { handle = "" } = useParams();
  const page = useApiQuery((api) => api.publicFunder(handle), [handle]);
  const listed = useAwardSharingQuery((api) => api.funderAwards(handle), [handle]);

  if (page.status === "loading") return <PublicState title={tr("funderPage.loading")} />;
  if (page.status === "error") {
    if (page.error instanceof ApiError && page.error.status === 404) return <NotFound />;
    return (
      <PublicState title={tr("funderPage.thisPageCouldNotBe")}>
        <ErrorBanner error={page.error} onRetry={page.reload} />
      </PublicState>
    );
  }

  const { funder, opportunities } = page.data;
  const open = opportunities.filter((o) => o.status === "open");
  // Funds as sections when more than one fund has open calls (sent once the public data carries funds).
  const withOpen = (page.data.funds ?? []).map((f) => ({ ...f, open: open.filter((o) => f.opportunityIds.includes(o.id)) })).filter((f) => f.open.length > 0);
  const byFund = withOpen.length > 1;
  // Each named fund is a section; the default fund's calls and any others come last, together.
  const fundSections = withOpen.filter((f) => !f.isDefault);
  const others = open.filter((o) => !fundSections.some((f) => f.open.includes(o)));
  const forecasted = opportunities.filter((o) => o.status === "forecasted");
  const nextForecast = forecasted[0];
  const site = funder.website?.replace(/^https?:\/\//, "").replace(/\/$/, "");
  // An older server sends only the level; a level means a Passport record stands behind it.
  const fromPassport = funder.verification ? funder.verification.source === "passport" : !!funder.verificationLevel;

  return (
    <>
      <title>{tr("funderPage.fundingOpportunities", { name: funder.name })}</title>
      <PublicFrame
        funder={funder}
        nav={
          <>
            <a href="#open">{tr("funderPage.openOpportunities")}</a>
            {forecasted.length > 0 && <a href="#forecast">{tr("funderPage.forecasted")}</a>}
            {(listed.data?.awards.length ?? 0) > 0 && <Link to={`/f/${funder.handle}/awards`}>{tr("funderPage.grantsAwarded")}</Link>}
          </>
        }
        hero={
          <div className="mission funder-hero">
            <h1>{funder.name}</h1>
            <span className="og-accent" aria-hidden="true"><span /><span /><span /></span>
            {funder.workspaceName && <p className="small text-on-tenant">{tr("funderPage.workspaceName", { workspaceName: funder.workspaceName })}</p>}
            {funder.mission && (
              <p className="sub text-on-tenant">
                {funder.mission}
              </p>
            )}
            <div className="fs-md u-display-flex u-align-items-center u-gap-18px u-flex-wrap-wrap u-margin-top-sp-1">
              {funder.website &&
                (fromPassport ? (
                  <a className="u-display-inline-flex u-align-items-center u-gap-6px" href={funder.website} rel="noopener">
                    <Globe className="ic" aria-hidden="true" />
                    {site}
                  </a>
                ) : (
                  // An unverified funder's website is shown, not linked: it may not be the funder's.
                  <span className="u-display-inline-flex u-align-items-center u-gap-6px">
                    <Globe className="ic" aria-hidden="true" />
                    {tr("funderPage.notChecked", { site })}
                  </span>
                ))}
              {fromPassport ? (
                <span className="u-display-inline-flex u-align-items-center u-gap-6px u-opacity-9">
                  <ShieldCheck className="ic" aria-hidden="true" />
                  {tr("funderPage.claimedInOpengrantsPassport")}
                </span>
              ) : (
                <span className="fs-sm u-display-inline-flex u-align-items-center u-gap-6px u-opacity-9">
                  <ShieldOff className="ic" aria-hidden="true" />
                  {tr("funderPage.thisFunderSOrganizationIs")}
                </span>
              )}
            </div>
          </div>
        }
      >
        <div className="wrap-c u-display-flex u-flex-direction-column">
          {!fromPassport && <UnverifiedFunderBanner name={funder.name} />}
          <section id="open">
            <div className="u-display-flex u-align-items-flex-end u-justify-content-space-between u-gap-sp-4 u-flex-wrap-wrap u-margin-bottom-sp-4">
              <div>
                <span className="eyebrow">{tr("funderPage.acceptingApplications")}</span>
                <h2 className="u-margin-bottom-0 u-margin-top-6px">{tr("funderPage.openOpportunities2")}</h2>
              </div>
              <span className="muted fs-md">
                {tr("funderPage.open", { length: open.length })}
              </span>
            </div>
            {open.length > 0 && byFund ? (
              <div className="u-display-flex u-flex-direction-column u-gap-sp-7">
                {[...fundSections.map((f) => ({ key: `f-${f.slug}`, title: f.name, slug: f.slug, description: f.description, open: f.open })), { key: "other-opportunities", title: tr("funderPage.otherOpportunities"), slug: "", description: null, open: others }]
                  .filter((f) => f.open.length > 0)
                  .map((f) => (
                    <section key={f.key} aria-labelledby={`fund-${f.key}`}>
                      <div className="u-display-flex u-align-items-baseline u-justify-content-space-between u-gap-sp-3 u-flex-wrap-wrap u-margin-bottom-sp-3">
                        <h3 id={`fund-${f.key}`} className="fs-2xl">
                          {f.title}
                        </h3>
                        {f.slug && (
                          <Link to={`/f/${funder.handle}/${f.slug}`} className="b fs-md" aria-label={tr("funderPage.allOf", { title: f.title })}>
                            {tr("funderPage.fundPage")} <ArrowRight className="ic ic-sm" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                      {f.description && <p className="fs-lg text-ink-500 u-margin-bottom-sp-3">{f.description}</p>}
                      <div className="u-display-grid u-grid-template-columns-507490c6 u-gap-sp-5">
                        {f.open.map((o) => (
                          <OpportunityCard key={o.id} handle={funder.handle} opp={o} />
                        ))}
                      </div>
                    </section>
                  ))}
              </div>
            ) : open.length > 0 ? (
              <div className="u-display-grid u-grid-template-columns-507490c6 u-gap-sp-5">
                {open.map((o) => (
                  <OpportunityCard key={o.id} handle={funder.handle} opp={o} />
                ))}
              </div>
            ) : (
              <div className="card empty u-min-height-200px u-justify-content-center">
                <Calendar className="ic" aria-hidden="true" />
                <h3>{tr("funderPage.noOpportunitiesAreOpenRight")}</h3>
                <p>
                  {nextForecast
                    ? nextForecast.keyDates.postDate?.date
                      ? tr("funderPage.nextCycleOpens", { name: funder.name, title: nextForecast.title, date: formatDate(nextForecast.keyDates.postDate.date) })
                      : tr("funderPage.nextCycle", { name: funder.name, title: nextForecast.title })
                    : tr("funderPage.hasNotAnnouncedItsNext", { name: funder.name })}
                </p>
                {nextForecast && (
                  <div className="acts">
                    <a href="#forecast" className="btn btn-tenant">
                      {tr("funderPage.seeWhatIsPlanned")}
                    </a>
                  </div>
                )}
              </div>
            )}
          </section>

          {forecasted.length > 0 && (
            <section id="forecast">
              <span className="eyebrow">{tr("funderPage.planned")}</span>
              <h2 className="u-margin-top-6px">{tr("funderPage.forecasted")}</h2>
              <div className="u-display-flex u-flex-direction-column u-gap-sp-3">
                {forecasted.map((o) => (
                  <div className="card u-padding-sp-5-sp-6 u-display-flex u-align-items-center u-justify-content-space-between u-gap-sp-5 u-flex-wrap-wrap" key={o.id}>
                    <div className="u-display-flex u-flex-direction-column u-gap-sp-1 u-max-width-720px">
                      <div className="u-display-flex u-align-items-center u-gap-10px u-flex-wrap-wrap">
                        <h3 className="fs-xl">{o.title}</h3>
                        <DeadlineBadge opp={o} />
                      </div>
                      <p className="fs-lg text-ink-500">
                        {o.description}
                        {formatAwardRange(o.funding) !== "—" ? ` ${tr("funderPage.expectedRange", { funding: formatAwardRange(o.funding) })}` : ""}
                      </p>
                    </div>
                    <Link to={`/f/${funder.handle}/o/${o.slug}`} className="btn btn-secondary" aria-label={tr("funderPage.detailsOf", { title: o.title })}>
                      {tr("funderPage.details")}
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}
          <FunderExtras handle={funder.handle} />
        </div>
      </PublicFrame>
    </>
  );
}
