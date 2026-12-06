// SPDX-License-Identifier: AGPL-3.0-only
// `/join/:token` (E4): an intermediary's co-branded onboarding page, for its funds' grantees and
// affiliated funders. It names the intermediary and its funds and shows the logo it uploaded, with
// its alt text; colours come only from the theme. Grantees go on into the normal applicant sign-up;
// funders set up a funder workspace here with funder setup's first step. Either way the new
// workspace is counted for this link, by its id.
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { ArrowRight, Building2, Handshake, Landmark, Link2Off } from "lucide-react";
import { forgetReferral, rememberReferral } from "../../api/loops.ts";
import { useLoopsApi, useLoopsQuery } from "../../api/loopsHooks.ts";
import { useServices } from "../../app/services.tsx";
import { VerificationBadge } from "../../components/status.tsx";
import { ErrorBanner, Loading, Notice } from "../../components/ui.tsx";
import { translator } from "../../i18n/index.tsx";
import { FunderQuickStart, LoopsFrame } from "./loopsParts.tsx";

const t = translator("public");
const isNotFound = (e: unknown) => (e as { status?: number } | null)?.status === 404;

/** Back from the applicant sign-up: count the organization the person just set up, then open it. */
function JoinedAsGrantee({ token }: { token: string }) {
  const { meState } = useServices();
  const loops = useLoopsApi();
  const navigate = useNavigate();
  const ran = useRef(false);
  const [done, setDone] = useState<string | null>(null);
  useEffect(() => {
    if (ran.current || meState.status !== "ready") return;
    ran.current = true;
    const mine = meState.me.workspaces.filter((w) => w.kind === "applicant" && w.role === "admin").reverse();
    void (async () => {
      for (const w of mine) {
        const r = await loops.claim({ workspaceId: w.id, source: "onboarding", token }).catch(() => null);
        if (r) {
          forgetReferral();
          return setDone(w.handle);
        }
      }
      setDone(mine[0]?.handle ?? "");
    })();
  }, [loops, meState, token]);
  if (done === null) return <Loading />;
  return (
    <Notice tone="ok" title={t("join.grantee.ready")}>
      {done ? (
        <button type="button" className="btn btn-primary" onClick={() => navigate(`/w/${done}`)}>
          {t("join.grantee.open")}
          <ArrowRight className="ic" aria-hidden="true" />
        </button>
      ) : null}
    </Notice>
  );
}

export default function Join() {
  const { token = "" } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const query = useLoopsQuery((api) => api.onboardingPage(token), [token]);
  const [funderSetup, setFunderSetup] = useState(params.get("setup") === "1");
  const page = query.status === "ready" ? query.data : null;
  useEffect(() => {
    if (page) rememberReferral({ source: "onboarding", token, name: page.intermediary.name });
  }, [page, token]);

  return (
    <LoopsFrame>
      <title>{page ? t("join.pageTitle", { name: page.intermediary.name }) : t("join.pageTitleGeneric")}</title>
      <div className="wrap-c u-display-flex u-flex-direction-column u-gap-sp-6 u-padding-top-sp-8 u-padding-bottom-sp-12 u-max-width-880px">
        {query.status === "loading" && <Loading />}
        {query.status === "error" &&
          (isNotFound(query.error) ? (
            <section className="card" aria-labelledby="join-gone">
              <div className="card-b row u-gap-sp-3 u-align-items-flex-start">
                <Link2Off className="ic ic-md" aria-hidden="true" />
                <div>
                  <h1 className="fs-2xl" id="join-gone">
                    {t("join.gone.title")}
                  </h1>
                  <p className="muted">{t("join.gone.text")}</p>
                  <Link to="/for-funders">{t("join.gone.forFunders")}</Link>
                </div>
              </div>
            </section>
          ) : (
            <ErrorBanner error={query.error} onRetry={query.reload} />
          ))}
        {page && (
          <>
            <header className="row u-gap-sp-5 u-align-items-center u-flex-wrap-wrap">
              {page.logo && <img className="u-max-height-sp-18 u-max-width-220px u-width-auto u-object-fit-contain" src={page.logo.url} alt={page.logo.alt} />}
              <div className="u-display-flex u-flex-direction-column u-gap-sp-2 u-flex-1-1-320px">
                <span className="eyebrow">{t("join.eyebrow")}</span>
                <h1 className="fs-3xl u-color-og-navy-dark">{t("join.title", { name: page.intermediary.name })}</h1>
                <div>
                  <VerificationBadge verification={page.intermediary.verification} />
                </div>
              </div>
            </header>
            <p className="fs-xl">{t("join.lede", { name: page.intermediary.name })}</p>
            <section className="card" aria-labelledby="join-funds">
              <div className="card-h">
                <h2 id="join-funds" className="row fs-lg">
                  <Landmark className="ic" aria-hidden="true" />
                  {t("join.funds", { name: page.intermediary.name })}
                </h2>
              </div>
              <div className="card-b">
                <ul className="u-margin-0 u-padding-left-sp-5">
                  {page.funds.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              </div>
            </section>
            {params.get("joined") === "applicant" ? (
              <JoinedAsGrantee token={token} />
            ) : (
              <div className="u-display-grid u-grid-template-columns-d5d9a0d9 u-gap-sp-4 u-align-items-start">
                <section className="card" aria-labelledby="join-grantee">
                  <div className="card-h">
                    <h2 id="join-grantee" className="row fs-lg">
                      <Building2 className="ic" aria-hidden="true" />
                      {t("join.grantee.title")}
                    </h2>
                  </div>
                  <div className="card-b u-display-flex u-flex-direction-column u-gap-10px">
                    <p>{t("join.grantee.text", { name: page.intermediary.name })}</p>
                    <div>
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          rememberReferral({ source: "onboarding", token, name: page.intermediary.name });
                          navigate(`/onboarding/applicant?next=${encodeURIComponent(`/join/${token}?joined=applicant`)}`);
                        }}
                      >
                        {t("join.grantee.start")}
                        <ArrowRight className="ic" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </section>
                <section className="card" aria-labelledby="join-funder">
                  <div className="card-h">
                    <h2 id="join-funder" className="row fs-lg">
                      <Handshake className="ic" aria-hidden="true" />
                      {t("join.funder.title")}
                    </h2>
                  </div>
                  <div className="card-b u-display-flex u-flex-direction-column u-gap-10px">
                    {funderSetup ? (
                      <FunderQuickStart source="onboarding" token={token} joiningWith={page.intermediary.name} headingId="join-funder" />
                    ) : (
                      <>
                        <p>{t("join.funder.text", { name: page.intermediary.name })}</p>
                        <div>
                          <button type="button" className="btn btn-secondary" onClick={() => setFunderSetup(true)}>
                            {t("join.funder.start")}
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                </section>
              </div>
            )}
            <p className="small muted">{t("join.free")}</p>
          </>
        )}
      </div>
    </LoopsFrame>
  );
}
