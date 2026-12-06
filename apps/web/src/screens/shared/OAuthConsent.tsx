// SPDX-License-Identifier: AGPL-3.0-only
// OAuth consent for an MCP client (`/consent?req=…`). The signed request names the client and
// the scopes it asked for; the person picks one workspace, can untick scopes, sees which actions
// stay behind a human gate, and approves or denies. The API returns where to send the browser.
import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router";
import { ArrowRight, Bot, Lock, TriangleExclamationPoint } from "lucide-react";
import { initialsOf, roleTitle } from "../../api/client.ts";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import { useServices } from "../../app/services.tsx";
import { signInPath } from "../../auth/RequireAuth.tsx";
import { ErrorBanner, Loading } from "../../components/ui.tsx";

import { translator } from "../../i18n/index.tsx";

const t = translator("shared");
const GATE_LABELS: Record<string, string> = {
  get commit_decisions() {
    return t("oAuthConsent.gateLabels.commit_decisions");
  },
  get release_tranche() {
    return t("oAuthConsent.gateLabels.release_tranche");
  },
  get submit_application() {
    return t("oAuthConsent.gateLabels.submit_application");
  },
  get sign_agreement() {
    return t("oAuthConsent.gateLabels.sign_agreement");
  },
  get accept_award() {
    return t("oAuthConsent.gateLabels.accept_award");
  },
  get send_communication() {
    return t("oAuthConsent.gateLabels.send_communication");
  },
  get decline_application() {
    return t("oAuthConsent.gateLabels.decline_application");
  },
};
const NEVER = ["sign_agreement", "accept_award", "release_tranche"];

/** Leaving the app for the client's redirect URI. A seam so tests can observe it. */
export const browser = { go: (url: string) => window.location.assign(url) };

function Step({ n, title, note }: { n: number; title: string; note?: string }) {
  return (
    <div className="row u-gap-10px">
      <span className="stp">
        <span className="s on">
          <span className="n">{n}</span>
        </span>
      </span>
      <h2 className="fs-lg">{title}</h2>
      {note && <span className="small muted">{note}</span>}
    </div>
  );
}

export default function OAuthConsent() {
  const { sessionState, meState } = useServices();
  const location = useLocation();
  const [params] = useSearchParams();
  const req = params.get("req") ?? "";
  const signedIn = sessionState.status === "signedIn";
  const request = useApiQuery(async (api) => (signedIn ? api.consentRequest(req) : null), [req, signedIn]);
  const [workspaceId, setWorkspaceId] = useState("");
  const [off, setOff] = useState<string[]>([]);
  const decide = useApiMutation((api, approve: boolean) => {
    const granted = request.data?.scopes.map((s) => s.scope).filter((s) => !off.includes(s)) ?? [];
    return api.decideConsent({ req, workspaceId, approve, ...(approve ? { scopes: granted } : {}) });
  });

  useEffect(() => {
    const first = request.data?.workspaces.find((w) => !w.requiresMfa && w.grantableScopes.length > 0) ?? request.data?.workspaces[0];
    if (first && !workspaceId) setWorkspaceId(first.id);
  }, [request.data, workspaceId]);

  if (sessionState.status === "signedOut") return <Navigate to={signInPath(location.pathname + location.search)} replace />;
  const me = meState.status === "ready" ? meState.me : null;
  const data = request.data;
  const ws = data?.workspaces.find((w) => w.id === workspaceId);
  const grantable = (scope: string) => !!ws?.grantableScopes.includes(scope);
  const selected = data?.scopes.filter((s) => grantable(s.scope) && !off.includes(s.scope)) ?? [];

  async function answer(approve: boolean) {
    const r = await decide.run(approve);
    if (r) browser.go(r.redirectTo);
  }

  return (
    <>
      <title>{t("oAuthConsent.connectAnAgentOpengrantsGms")}</title>
      <div className="gms gms-frame u-bg-hero">
        <header className="u-height-sp-16 u-display-flex u-align-items-center u-justify-content-space-between u-padding-0-sp-10 u-border-bottom-1px-solid-line u-bg-surface">
          <Link to="/" className="row u-gap-10px">
            <img className="u-height-sp-5" src="/brand/opengrants-logo-black.png" alt="OpenGrants" />
            <span className="u-font-family-font-display u-font-weight-500 u-c-teal fs-lg">GMS</span>
          </Link>
          {me && (
            <div className="row u-gap-10px u-min-width-0">
              <span className="small muted u-min-width-0 u-overflow-wrap-anywhere">
                {t("oAuthConsent.signedInAs", { email: me.email })}
              </span>
              <span className="av" aria-hidden="true">
                {initialsOf(me.email)}
              </span>
            </div>
          )}
        </header>
        <main className="u-flex-1-1-auto u-display-flex u-flex-direction-column u-align-items-center u-padding-sp-8-sp-4-sp-16 u-gap-sp-5">
          <section className="card u-width-760px u-max-width-100 u-box-shadow-shadow-card-hover">
            <div className="card-b u-padding-sp-8 u-display-flex u-flex-direction-column u-gap-sp-6">
              {(request.status === "loading" || sessionState.status === "loading") && <Loading label={t("oAuthConsent.readingTheRequest")} />}
              {request.status === "error" && <ErrorBanner error={request.error} title={t("oAuthConsent.thisConnectionRequestCannotBe")} />}
              {data && (
                <>
                  <div className="row wrap u-gap-sp-4">
                    <div className="row u-gap-10px">
                      <span className="av av-xl av-a u-r-md">
                        <Bot className="ic ic-md" aria-hidden="true" />
                      </span>
                      <ArrowRight className="ic ic-md text-ink-500" aria-hidden="true" />
                      <span className="u-width-sp-12 u-height-sp-12 u-r-md u-bg-surface u-border-1px-solid-line u-display-inline-flex u-align-items-center u-justify-content-center">
                        <img className="u-width-sp-7 u-height-sp-7" src="/brand/opengrants-icon-color.png" alt="" />
                      </span>
                    </div>
                    <div>
                      <h1 className="fs-2xl">{t("oAuthConsent.wantsToConnectToOpengrants", { name: data.client.name })}</h1>
                      <p className="small muted u-margin-top-sp-1">
                        {t.rich("oAuthConsent.theAgentActsAsYou", { redirectHost: data.client.redirectHost, span: (chunks) => <span className="mono">{chunks}</span> })}
                        {data.client.dynamicallyRegistered && ` ${t("oAuthConsent.thisClientRegisteredItselfConnect")}`}
                      </p>
                    </div>
                  </div>

                  <fieldset className="u-border-0 u-padding-0 u-margin-0 u-display-flex u-flex-direction-column u-gap-10px">
                    <legend className="sr">{t("oAuthConsent.chooseAWorkspace")}</legend>
                    <Step n={1} title={t("oAuthConsent.chooseAWorkspace")} />
                    {data.workspaces.length === 0 && <p className="muted">{t("oAuthConsent.youAreNotAMember")}</p>}
                    {data.workspaces.map((w) => (
                      <label key={w.id} className={["radio card u-padding-sp-3-14px u-align-items-center u-cursor-pointer", w.id === workspaceId ? "u-bc-teal u-bg-teal-100" : ""].filter(Boolean).join(" ")}>
                        <input type="radio" name="workspace" value={w.id} checked={w.id === workspaceId} onChange={() => setWorkspaceId(w.id)} />
                        <div className="grow">
                          <div className="b">{w.name}</div>
                          <div className="small muted">
                            {t("oAuthConsent.yourRoleTheAgentGets", { role: roleTitle(w.role) })}
                            {w.requiresMfa && ` · ${t("oAuthConsent.verifyWithYourAuthenticatorApp")}`}
                          </div>
                        </div>
                        <span className="role">{w.kind === "funder" ? t("oAuthConsent.funder") : t("oAuthConsent.applicant")}</span>
                      </label>
                    ))}
                  </fieldset>

                  <fieldset className="u-border-0 u-padding-0 u-margin-0 u-display-flex u-flex-direction-column u-gap-10px">
                    <legend className="sr">{t("oAuthConsent.scopes")}</legend>
                    <Step n={2} title={t("oAuthConsent.scopes")} note={`${selected.length} of ${data.scopes.length} selected`} />
                    <div className="u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-sp-2-sp-4">
                      {data.scopes.map((s) => (
                        <label key={s.scope} className="cb">
                          <input type="checkbox" checked={grantable(s.scope) && !off.includes(s.scope)} disabled={!grantable(s.scope)} onChange={(e) => setOff((o) => (e.target.checked ? o.filter((x) => x !== s.scope) : [...o, s.scope]))} />
                          <span>
                            {s.description} <span className="mono muted">{s.scope}</span>
                            {!grantable(s.scope) && <span className="small muted"> {t("oAuthConsent.yourRoleCannotGrantThis")}</span>}
                          </span>
                        </label>
                      ))}
                    </div>
                  </fieldset>

                  <div className="u-display-flex u-flex-direction-column u-gap-10px">
                    <Step n={3} title={t("oAuthConsent.gatedActions")} />
                    <div className="apr">
                      <div className="hd">
                        <Lock className="ic" aria-hidden="true" />
                        {t("oAuthConsent.howTheHumanGateWorks")}
                      </div>
                      <div className="bd">
                        <p>{t("oAuthConsent.whenTheAgentCallsA")}</p>
                        <ul className="u-display-flex u-flex-direction-column u-gap-6px">
                          {data.gatedActions.map((g) => (
                            <li key={g} className="row u-gap-sp-2">
                              <Lock className="ic u-c-agent" aria-hidden="true" />
                              <span>
                                {t.rich(NEVER.includes(g) ? "oAuthConsent.gateNever" : "oAuthConsent.gateWaits", { action: GATE_LABELS[g] ?? g.replace(/_/g, " "), b: (chunks) => <span className="b">{chunks}</span> })}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {ws?.requiresMfa && (
                    <div className="bnr bnr-warn">
                      <TriangleExclamationPoint className="ic" aria-hidden="true" />
                      <div>
                        <div className="t">{t("oAuthConsent.verifyWithYourAuthenticatorApp2")}</div>
                        <div className="d">
                          <Link to={signInPath(location.pathname + location.search, "mfa")}>{t("oAuthConsent.verifyNow")}</Link>
                        </div>
                      </div>
                    </div>
                  )}
                  {decide.error !== null && <ErrorBanner error={decide.error} />}
                  <div className="row u-justify-content-space-between u-gap-sp-3 u-flex-wrap-wrap u-padding-top-10px u-border-top-1px-solid-surface-sunk">
                    <span className="small muted">
                      {t.rich("oAuthConsent.revokeAnyTimeInAccount", { link: (chunks) => <Link to="/account/agents">{chunks}</Link> })}
                    </span>
                    <div className="row u-gap-10px">
                      <button type="button" className="btn btn-secondary btn-lg" disabled={decide.state === "saving"} onClick={() => answer(false)}>
                        {t("oAuthConsent.deny")}
                      </button>
                      <button type="button" className="btn btn-primary btn-lg" disabled={decide.state === "saving" || !ws || ws.requiresMfa || selected.length === 0} onClick={() => answer(true)}>
                        {t("oAuthConsent.connect")}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </section>
        </main>
      </div>
    </>
  );
}
