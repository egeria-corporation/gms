// SPDX-License-Identifier: AGPL-3.0-only
// `/partners` (E4): the partner directory. Intermediaries (workspaces that run several funds) that
// asked to be listed and that an operator approved: name, region, number of funds, how verified,
// and a link to their public page. Nothing else about them, and nothing about who they fund.
import { ExternalLink, Handshake, Landmark, MapPin } from "lucide-react";
import { Link } from "react-router";
import { useLoopsQuery } from "../../api/loopsHooks.ts";
import { VerificationBadge } from "../../components/status.tsx";
import { EmptyState, ErrorBanner, Loading } from "../../components/ui.tsx";
import { translator } from "../../i18n/index.tsx";
import { LoopsFrame } from "./loopsParts.tsx";

const t = translator("public");

export default function Partners() {
  const query = useLoopsQuery((api) => api.partners(), []);
  return (
    <LoopsFrame>
      <title>{t("partners.pageTitle")}</title>
      <div className="wrap-c u-display-flex u-flex-direction-column u-gap-sp-5 u-padding-top-sp-8 u-padding-bottom-sp-12">
        <header className="u-display-flex u-flex-direction-column u-gap-10px u-max-width-720px">
          <h1 className="row fs-3xl u-color-og-navy-dark">
            <Handshake className="ic ic-lg" aria-hidden="true" />
            {t("partners.title")}
          </h1>
          <p>{t("partners.lede")}</p>
        </header>
        {query.status === "loading" && <Loading label={t("partners.loading")} />}
        {query.status === "error" && <ErrorBanner error={query.error} onRetry={query.reload} />}
        {query.status === "ready" &&
          (query.data.length === 0 ? (
            <div className="card">
              <EmptyState icon={Handshake} title={t("partners.empty")}>
                {t("partners.emptyNote")}
              </EmptyState>
            </div>
          ) : (
            <ul className="u-list-style-none u-padding-0 u-margin-0 u-display-grid u-grid-template-columns-d7982f07 u-gap-sp-4" aria-label={t("partners.listLabel")}>
              {query.data.map((p) => (
                <li key={p.handle} className="card" aria-labelledby={`partner-${p.handle}`}>
                  <div className="card-b u-display-flex u-flex-direction-column u-gap-10px">
                    <h2 className="fs-xl" id={`partner-${p.handle}`}>
                      {p.name}
                    </h2>
                    <div>
                      <VerificationBadge verification={p.verification} />
                    </div>
                    <dl className="kv">
                      <dt>
                        <MapPin className="ic ic-sm" aria-hidden="true" /> {t("partners.region")}
                      </dt>
                      <dd>{p.region}</dd>
                      <dt>
                        <Landmark className="ic ic-sm" aria-hidden="true" /> {t("partners.funds")}
                      </dt>
                      <dd>{t("partners.fundCount", { count: p.funds })}</dd>
                    </dl>
                  </div>
                  <div className="card-f">
                    <Link to={`/f/${p.handle}`} className="b row u-gap-6px">
                      {t("partners.publicPage", { name: p.name })}
                      <ExternalLink className="ic ic-sm" aria-hidden="true" />
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          ))}
        <p className="small muted">
          {t.rich("partners.howToJoin", { link: (chunks) => <Link to="/for-funders">{chunks}</Link> })}
        </p>
      </div>
    </LoopsFrame>
  );
}
