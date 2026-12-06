// SPDX-License-Identifier: AGPL-3.0-only
// `/f/:handle/:fundSlug` — one fund's public page: the fund's name and description under the
// funder's brand, and the fund's open and forecasted opportunities. Everything here comes from
// `GET /gms/public/funders/{handle}/funds/{slug}` (published fields only; never a budget or an advisor).
import { Link, useParams } from "react-router";
import { Calendar } from "lucide-react";
import { ApiError } from "../../api/client.ts";
import { useApiQuery } from "../../api/hooks.ts";
import { FundMark } from "../../components/FundSwitcher.tsx";
import { NotFound } from "../../components/NotFound.tsx";
import { ErrorBanner } from "../../components/ui.tsx";
import { DeadlineBadge, OpportunityCard } from "./FunderPage.tsx";
import { PublicFrame, PublicState } from "./PublicFrame.tsx";

import { translator } from "../../i18n/index.tsx";

const t = translator("public");
export default function FundPage() {
  const { handle = "", fundSlug = "" } = useParams();
  const page = useApiQuery(async (api) => api.publicFund(handle, fundSlug), [handle, fundSlug]);

  if (page.status === "loading") return <PublicState title={t("fundPage.loading")} />;
  if (page.status === "error") {
    if (page.error instanceof ApiError && page.error.status === 404) return <NotFound />;
    return (
      <PublicState title={t("fundPage.thisPageCouldNotBe")}>
        <ErrorBanner error={page.error} onRetry={page.reload} />
      </PublicState>
    );
  }

  const { funder, fund, open, forecasted } = page.data;
  const home = `/f/${funder.handle}`;
  return (
    <>
      <title>{`${fund.name} — ${funder.name}`}</title>
      <PublicFrame
        funder={funder}
        nav={
          <>
            <Link to={home}>{t("fundPage.allOf", { name: funder.name })}</Link>
            {forecasted.length > 0 && <a href="#forecast">{t("fundPage.forecasted")}</a>}
          </>
        }
        hero={
          <div className="mission">
            <div className="u-display-flex u-align-items-center u-gap-sp-3">
              {fund.brand.logoUrl ? <img className="u-height-sp-10 u-width-auto u-r-sm" src={fund.brand.logoUrl} alt="" /> : <FundMark fund={fund} size={40} />}
              <h1>{fund.name}</h1>
            </div>
            <p className="sub text-on-tenant">
              {t("fundPage.aFundOf", { name: funder.name })}
            </p>
            {fund.description && (
              <p className="sub text-on-tenant">
                {fund.description}
              </p>
            )}
          </div>
        }
      >
        <div className="wrap-c u-display-flex u-flex-direction-column">
          <section id="open">
            <div className="u-display-flex u-align-items-flex-end u-justify-content-space-between u-gap-sp-4 u-flex-wrap-wrap u-margin-bottom-sp-4">
              <div>
                <span className="eyebrow">{t("fundPage.acceptingApplications")}</span>
                <h2 className="u-margin-bottom-0 u-margin-top-6px">{t("fundPage.openOpportunities")}</h2>
              </div>
              <span className="muted fs-md">
                {t("fundPage.open", { length: open.length })}
              </span>
            </div>
            {open.length > 0 ? (
              <div className="u-display-grid u-grid-template-columns-507490c6 u-gap-sp-5">
                {open.map((o) => (
                  <OpportunityCard key={o.id} handle={funder.handle} opp={o} />
                ))}
              </div>
            ) : (
              <div className="card empty u-min-height-200px u-justify-content-center">
                <Calendar className="ic" aria-hidden="true" />
                <h3>{t("fundPage.nothingIsOpenInThis")}</h3>
                <p>
                  <Link to={home}>{t("fundPage.seeWhatHasOpen", { name: funder.name })}</Link>
                </p>
              </div>
            )}
          </section>
          {forecasted.length > 0 && (
            <section id="forecast">
              <span className="eyebrow">{t("fundPage.planned")}</span>
              <h2 className="u-margin-top-6px">{t("fundPage.forecasted")}</h2>
              <div className="u-display-flex u-flex-direction-column u-gap-sp-3">
                {forecasted.map((o) => (
                  <div className="card u-padding-sp-5-sp-6 u-display-flex u-align-items-center u-justify-content-space-between u-gap-sp-5 u-flex-wrap-wrap" key={o.id}>
                    <div className="u-display-flex u-align-items-center u-gap-10px u-flex-wrap-wrap">
                      <h3 className="fs-xl">{o.title}</h3>
                      <DeadlineBadge opp={o} />
                    </div>
                    <Link to={`/f/${funder.handle}/o/${o.slug}`} className="btn btn-secondary" aria-label={t("fundPage.detailsOf", { title: o.title })}>
                      {t("fundPage.details")}
                    </Link>
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      </PublicFrame>
    </>
  );
}
