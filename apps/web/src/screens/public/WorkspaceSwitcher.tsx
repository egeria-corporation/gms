// SPDX-License-Identifier: AGPL-3.0-only
// Every workspace the signed-in person belongs to, as a page: the same list the top bar's
// workspace menu opens (design board P5), for the places that have no workspace yet in view.
import { Link, useNavigate } from "react-router";
import { ArrowRight, Building, Landmark, LogOut, Plus } from "lucide-react";
import { roleTitle, type MeWorkspace } from "../../api/client.ts";
import { useServices } from "../../app/services.tsx";
import { signInPath } from "../../auth/RequireAuth.tsx";
import { AccountShell } from "../../components/AccountShell.tsx";
import { EmptyState, ErrorBanner, Loading } from "../../components/ui.tsx";

import { translator } from "../../i18n/index.tsx";

const t = translator("public");
function Card({ ws }: { ws: MeWorkspace }) {
  const funder = ws.kind === "funder";
  const Icon = funder ? Landmark : Building;
  return (
    <li>
      <Link to={`/w/${ws.handle}`} className="card u-display-grid u-grid-template-columns-44px-minmax-0-1fr-auto u-gap-14px u-align-items-center u-padding-sp-4-sp-5 u-text-decoration-none color-inherit">
        <span className={["u-width-sp-11 u-height-sp-11 u-r-md u-display-inline-flex u-align-items-center u-justify-content-center", funder ? "u-background-og-navy-dark" : "u-bg-blue-light", funder ? "u-color-og-white" : "u-c-info"].filter(Boolean).join(" ")} aria-hidden="true">
          <Icon className="ic ic-md" aria-hidden="true" />
        </span>
        <span className="u-display-flex u-flex-direction-column u-gap-2px u-min-width-0">
          <span className="b u-color-og-navy-dark fs-lg">
            {ws.name}
          </span>
          <span className="small muted">
            {roleTitle(ws.role)}
            {ws.requiresMfa ? ` · ${t("workspaceSwitcher.authenticatorRequired")}` : ""}
          </span>
        </span>
        <span className="row u-gap-10px">
          <span className="role">{funder ? t("workspaceSwitcher.funder") : t("workspaceSwitcher.applicant")}</span>
          <ArrowRight className="ic" aria-hidden="true" />
        </span>
      </Link>
    </li>
  );
}

export default function WorkspaceSwitcher() {
  const { auth, sessionState, meState, reloadMe } = useServices();
  const navigate = useNavigate();
  const signedOut = sessionState.status === "signedOut";
  return (
    <>
      <title>{t("workspaceSwitcher.workspacesOpengrantsGms")}</title>
      <AccountShell active="workspaces">
        <div className="ph">
          <div>
            <div className="title">
              <h1>{t("workspaceSwitcher.workspaces")}</h1>
            </div>
            <div className="meta">
              <span>{t("workspaceSwitcher.anOrganizationThatBothFunds")}</span>
            </div>
          </div>
          {!signedOut && (
            <div className="actions">
              <button
                className="btn btn-secondary"
                type="button"
                onClick={async () => {
                  await auth.signOut();
                  navigate("/signin");
                }}
              >
                <LogOut className="ic" aria-hidden="true" />
                {t("workspaceSwitcher.signOut")}
              </button>
            </div>
          )}
        </div>
        {signedOut && (
          <div className="card">
            <EmptyState icon={Building} title={t("workspaceSwitcher.signInToSeeYour")} actions={<Link to={signInPath("/workspaces")} className="btn btn-primary">{t("workspaceSwitcher.signIn")}</Link>} />
          </div>
        )}
        {!signedOut && (meState.status === "loading" || sessionState.status === "loading") && <Loading label={t("workspaceSwitcher.loadingYourWorkspaces")} />}
        {!signedOut && meState.status === "error" && <ErrorBanner error={meState.error} onRetry={reloadMe} />}
        {!signedOut && meState.status === "ready" && (
          <div className="u-display-flex u-flex-direction-column u-gap-sp-5 u-max-width-760px">
            {meState.me.workspaces.length === 0 ? (
              <div className="card">
                <EmptyState icon={Building} title={t("workspaceSwitcher.youAreNotInA")}>
                  {t("workspaceSwitcher.createAFunderWorkspaceOr")}
                </EmptyState>
              </div>
            ) : (
              <ul className="u-display-flex u-flex-direction-column u-gap-sp-3">
                {meState.me.workspaces.map((ws) => (
                  <Card key={ws.id} ws={ws} />
                ))}
              </ul>
            )}
            <div className="row u-gap-sp-3 u-flex-wrap-wrap">
              <Link to="/onboarding/funder" className="btn btn-secondary">
                <Plus className="ic" aria-hidden="true" />
                {t("workspaceSwitcher.createAFunderWorkspace")}
              </Link>
              <Link to="/onboarding/applicant" className="btn btn-secondary">
                <Plus className="ic" aria-hidden="true" />
                {t("workspaceSwitcher.setUpAnApplicantOrganization")}
              </Link>
            </div>
          </div>
        )}
      </AccountShell>
    </>
  );
}
