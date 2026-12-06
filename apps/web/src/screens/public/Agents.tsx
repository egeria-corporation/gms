// SPDX-License-Identifier: AGPL-3.0-only
// For agents and the people who connect them: what the GMS offers over MCP, how to connect, and
// which actions always come back to a person. When an API is configured, the live tool reference
// is read from its /llms.txt, so this page cannot drift from what the server actually serves.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Bot, Check, ExternalLink, Lock, ShieldCheck } from "lucide-react";
import { env } from "../../env.ts";

import { translator } from "../../i18n/index.tsx";

import { LanguageSwitcher } from "../../components/LanguageSwitcher.tsx";
const t = translator("public");
const ORIGIN = env.apiBaseUrl || "https://gms.opengrants.io";

/** Calls that pause for a person's approval when an agent makes them. */
const GATED = (): { tool: string; what: string; humanOnly: boolean }[] => ([
  { tool: "submit_application", what: t("agents.gated.n0.what"), humanOnly: false },
  { tool: "decline_application", what: t("agents.gated.n1.what"), humanOnly: false },
  { tool: "commit_decisions", what: t("agents.gated.n2.what"), humanOnly: false },
  { tool: "send_communication", what: t("agents.gated.n3.what"), humanOnly: false },
  { tool: "accept_award", what: t("agents.gated.n4.what"), humanOnly: true },
  { tool: "sign_agreement", what: t("agents.gated.n5.what"), humanOnly: true },
  { tool: "release_tranche", what: t("agents.gated.n6.what"), humanOnly: true },
]);

const CAN_DO = () => ([
  t("agents.canDo.n0"),
  t("agents.canDo.n1"),
  t("agents.canDo.n2"),
  t("agents.canDo.n3"),
  t("agents.canDo.n4"),
]);

export default function Agents() {
  const [reference, setReference] = useState<{ status: "idle" | "loading" | "ready" | "unavailable"; text?: string }>({ status: env.useMocks ? "idle" : "loading" });
  useEffect(() => {
    if (env.useMocks || !env.apiBaseUrl) return;
    let live = true;
    fetch(`${env.apiBaseUrl}/llms.txt`).then(
      async (r) => {
        if (!live) return;
        setReference(r.ok ? { status: "ready", text: await r.text() } : { status: "unavailable" });
      },
      () => live && setReference({ status: "unavailable" }),
    );
    return () => {
      live = false;
    };
  }, []);
  return (
    <>
      <title>{t("agents.forAgentsOpengrantsGms")}</title>
      <div className="gms pub gms-frame">
        <header className="u-border-bottom-1px-solid-og-gray-200 u-background-og-white">
          <div className="wrap-c u-display-flex u-align-items-center u-justify-content-space-between u-gap-sp-6 u-min-height-sp-16 u-flex-wrap-wrap">
            <Link className="u-display-flex u-align-items-center u-gap-10px u-text-decoration-none u-font-family-font-display u-fw-700 u-color-og-navy-dark fs-lg" to="/">
              <img className="u-height-22px u-width-auto u-display-block" src="/brand/opengrants-logo-black.png" alt="OpenGrants" />
              <span className="u-color-og-teal-dark u-font-weight-500">GMS</span>
            </Link>
            <nav className="u-display-flex u-align-items-center u-gap-sp-6 fs-md u-fw-700 u-flex-wrap-wrap" aria-label={t("agents.primary")}>
              <Link className="u-color-og-gray-800" to="/">
                {t("agents.home")}
              </Link>
              <Link to="/signin" className="btn btn-secondary">
                {t("agents.signIn")}
              </Link>
            </nav>
          </div>
        </header>
        <main>
          <section className="u-bg-hero u-padding-sp-12-0-sp-10 u-border-top-0">
            <div className="wrap-c u-display-flex u-flex-direction-column u-gap-sp-4">
              <span className="og-eyebrow u-color-og-teal-dark">
                <Bot className="ic" aria-hidden="true" />
                {t("agents.forAgents")}
              </span>
              <h1 className="fs-4xl u-max-width-760px u-color-og-navy-dark">{t("agents.agentsAreFirstClassUsers")}</h1>
              <p className="fs-xl u-max-width-720px u-line-height-1-6">
                {t("agents.everythingAPersonCanDo")}
              </p>
            </div>
          </section>

          <section>
            <div className="wrap-c u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-sp-5">
              <div className="card u-padding-sp-6 u-display-flex u-flex-direction-column u-gap-sp-3">
                <h2 className="fs-2xl u-margin-bottom-0">{t("agents.connect")}</h2>
                <ol className="u-display-flex u-flex-direction-column u-gap-10px fs-lg u-list-style-decimal u-padding-left-sp-5">
                  <li>
                    {t.rich("agents.addTheMcpServerMcp", { ORIGIN, code: (chunks) => <code>{chunks}</code> })}
                  </li>
                  <li>{t("agents.theClientRegistersItselfAnd")}</li>
                  <li>{t("agents.aSignedInPersonPicks")}</li>
                  <li>{t("agents.theAgentSTokenIs")}</li>
                </ol>
                <p className="help">
                  {t.rich("agents.discoveryWellKnownOauthProtected", { ORIGIN, code: (chunks) => <code>{chunks}</code>, code2: (chunks) => <code>{chunks}</code>, code3: (chunks) => <code>{chunks}</code>, code4: (chunks) => <code>{chunks}</code> })}
                </p>
              </div>
              <div className="card u-padding-sp-6 u-display-flex u-flex-direction-column u-gap-sp-3">
                <h2 className="fs-2xl u-margin-bottom-0">{t("agents.whatAnAgentCanDo")}</h2>
                <ul className="u-display-flex u-flex-direction-column u-gap-sp-2 fs-lg">
                  {CAN_DO().map((line) => (
                    <li className="u-display-flex u-gap-10px u-align-items-flex-start" key={line}>
                      <Check className="ic u-color-og-teal-dark u-margin-top-5px" aria-hidden="true" />
                      {line}
                    </li>
                  ))}
                </ul>
                <p className="help">{t.rich("agents.theSameDataIsReadable", { code: (chunks) => <code>{chunks}</code> })}</p>
              </div>
            </div>
          </section>

          <section>
            <div className="wrap-c u-display-flex u-flex-direction-column u-gap-sp-4">
              <h2>{t("agents.humanGates")}</h2>
              <p className="u-max-width-760px">
                {t.rich("agents.whenAnAgentCallsOne", { code: (chunks) => <code>{chunks}</code>, code2: (chunks) => <code>{chunks}</code> })}
              </p>
              <div className="tbl-wrap" tabIndex={0} role="region" aria-label={t("agents.toolsThatNeedAPerson")}>
                <table className="tbl fs-lg">
                  <caption className="sr">{t("agents.toolsThatNeedAPerson2")}</caption>
                  <thead>
                    <tr>
                      <th scope="col">{t("agents.action")}</th>
                      <th scope="col">{t("agents.tool")}</th>
                      <th scope="col">{t("agents.whoCompletesIt")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {GATED().map((g) => (
                      <tr key={g.tool}>
                        <td className="u-white-space-normal">{g.what}</td>
                        <td>
                          <code>{g.tool}</code>
                        </td>
                        <td className="u-white-space-normal">
                          {g.humanOnly ? (
                            <span className="bdg bdg-warn">
                              <Lock className="ic" aria-hidden="true" />
                              {t("agents.aPersonAlways")}
                            </span>
                          ) : (
                            <span className="bdg bdg-agent">
                              <ShieldCheck className="ic" aria-hidden="true" />
                              {t("agents.aPersonApprovesTheAgent")}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="help">{t("agents.theGmsNeverStoresBank")}</p>
            </div>
          </section>

          <section>
            <div className="wrap-c u-display-flex u-flex-direction-column u-gap-sp-3">
              <h2>{t("agents.toolReference")}</h2>
              {reference.status === "ready" ? (
                <pre className="u-white-space-pre-wrap u-max-height-560px u-overflow-auto" tabIndex={0} role="region" aria-label={t("agents.toolReferenceFromLlmsTxt")}>
                  {reference.text}
                </pre>
              ) : (
                <p>
                  {reference.status === "loading" ? `${t("agents.loadingTheReference")} ` : reference.status === "unavailable" ? `${t("agents.theReferenceCouldNotBe")} ` : ""}
                  {t.rich("agents.fullListServedAt", {
                    origin: ORIGIN,
                    short: (chunks) => (
                      <a href={`${ORIGIN}/llms.txt`}>
                        {chunks} <ExternalLink className="ic ic-sm" aria-hidden="true" />
                      </a>
                    ),
                    full: (chunks) => <a href={`${ORIGIN}/llms-full.txt`}>{chunks}</a>,
                  })}
                </p>
              )}
            </div>
          </section>
        </main>
        <footer className="pub-foot u-margin-top-auto">
          <div className="wrap-c">
            <div className="u-display-flex u-align-items-center u-gap-10px">
              <img className="u-width-sp-5 u-height-sp-5" src="/brand/opengrants-icon-color.png" alt="" />
              <span>{t("agents.opengrantsGms")}</span>
            </div>
            <div className="u-display-flex u-gap-18px u-flex-wrap-wrap">
              <Link to="/">{t("agents.home")}</Link>
              <a href={`${ORIGIN}/openapi.json`}>{t("agents.openapi")}</a>
            </div>
          </div>
          <div className="wrap-c lang-row">
            <LanguageSwitcher />
          </div>
        </footer>
      </div>
    </>
  );
}
