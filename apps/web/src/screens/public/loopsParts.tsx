// SPDX-License-Identifier: AGPL-3.0-only
// What the funder loops' public pages share (E4): their frame, and funder setup's first step in
// place (name and handle, the same `POST /gms/workspaces` as funder setup), after which the new
// workspace is counted for the link the person came from and the normal funder setup continues
// with its brand step. Signed out, the person signs in with the normal sign-in first and comes back.
import { useState, type FormEvent, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowRight, Handshake, Mail, Sparkles } from "lucide-react";
import { forgetReferral, rememberReferral, type ReferralSource } from "../../api/loops.ts";
import { useLoopsApi } from "../../api/loopsHooks.ts";
import { useServices } from "../../app/services.tsx";
import { signInPath } from "../../auth/RequireAuth.tsx";
import { LanguageSwitcher } from "../../components/LanguageSwitcher.tsx";
import { ErrorBanner, Field, fillRequiredLabel, problemFor } from "../../components/ui.tsx";
import { translator } from "../../i18n/index.tsx";
import { slugify } from "../../lib/format.ts";

const t = translator("public");

/** Funder setup keeps the workspace it is setting up here (FunderOnboarding.tsx's RESUME_KEY), so it opens at the brand step. */
export const FUNDER_SETUP_RESUME_KEY = "gms.onboarding.funder";

export function LoopsFrame({ children }: { children: ReactNode }) {
  const { sessionState } = useServices();
  const signedIn = sessionState.status === "signedIn";
  return (
    <div className="gms pub gms-frame u-display-flex u-flex-direction-column u-min-height-100vh">
      <header className="u-border-bottom-1px-solid-og-gray-200 u-background-og-white">
        <div className="wrap-c u-display-flex u-align-items-center u-justify-content-space-between u-gap-sp-6 u-min-height-sp-16 u-flex-wrap-wrap">
          <Link className="u-display-flex u-align-items-center u-gap-10px u-text-decoration-none u-font-family-font-display u-fw-700 u-color-og-navy-dark fs-lg" to="/">
            <img className="u-height-22px u-width-auto u-display-block" src="/brand/opengrants-logo-black.png" alt="OpenGrants" />
            <span className="u-color-og-teal-dark u-font-weight-500">GMS</span>
          </Link>
          <nav className="u-display-flex u-align-items-center u-gap-sp-6 fs-md u-fw-700 u-flex-wrap-wrap" aria-label={t("loops.nav.primary")}>
            <Link className="u-color-og-gray-800 u-display-inline-flex u-align-items-center u-gap-6px" to="/for-funders">
              <Sparkles className="ic" aria-hidden="true" />
              {t("loops.nav.forFunders")}
            </Link>
            <Link className="u-color-og-gray-800 u-display-inline-flex u-align-items-center u-gap-6px" to="/partners">
              <Handshake className="ic" aria-hidden="true" />
              {t("loops.nav.partners")}
            </Link>
            {signedIn ? (
              <Link to="/workspaces" className="btn btn-secondary">
                {t("loops.nav.yourWorkspaces")}
              </Link>
            ) : (
              <Link to="/signin" className="btn btn-secondary">
                {t("loops.nav.signIn")}
              </Link>
            )}
          </nav>
        </div>
      </header>
      <main className="u-flex-1">{children}</main>
      <footer className="pub-foot">
        <div className="wrap-c">
          <div className="u-display-flex u-align-items-center u-gap-10px">
            <img className="u-width-sp-5 u-height-sp-5" src="/brand/opengrants-icon-color.png" alt="" />
            <span>{t("loops.footer.free")}</span>
          </div>
          <div className="u-display-flex u-gap-18px u-flex-wrap-wrap">
            <Link to="/">{t("loops.footer.about")}</Link>
          </div>
        </div>
        <div className="wrap-c lang-row">
          <LanguageSwitcher />
        </div>
      </footer>
    </div>
  );
}

/**
 * Funder setup's first step, where the person is: sign in (the normal sign-in) when signed out,
 * then the organization's name and public handle. The workspace is made the way funder setup makes
 * it, counted for `source`'s link, and the person continues with funder setup's brand step (after
 * the second step of sign-in, which a funder admin needs).
 */
export function FunderQuickStart({ source, token, joiningWith, headingId }: { source: ReferralSource; token: string | null; joiningWith?: string | null; headingId: string }) {
  const { api, sessionState, meState, reloadMe } = useServices();
  const loops = useLoopsApi();
  const navigate = useNavigate();
  const location = useLocation();
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [handleTouched, setHandleTouched] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const handleValue = handleTouched ? handle : slugify(name).slice(0, 40);

  if (sessionState.status !== "signedIn") {
    const back = `${location.pathname}${location.search ? `${location.search}&` : "?"}setup=1`;
    return (
      <div className="u-display-flex u-flex-direction-column u-gap-10px">
        <p className="muted">{t("loops.quickStart.signInFirst")}</p>
        <div>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              if (token) rememberReferral({ source, token, name: joiningWith ?? null });
              navigate(signInPath(back));
            }}
          >
            <Mail className="ic" aria-hidden="true" />
            {t("loops.quickStart.continueWithEmail")}
          </button>
        </div>
      </div>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const made = await api.createWorkspace({ kind: "funder", handle: handleValue, displayName: name.trim() });
      // Counting never stands in the way of setup: a refusal is not shown.
      if (token) await loops.claim({ workspaceId: made.workspace.id, source, token }).catch(() => undefined);
      forgetReferral();
      try {
        window.sessionStorage.setItem(FUNDER_SETUP_RESUME_KEY, made.workspace.id);
      } catch {
        // Without session storage funder setup starts again from its first step, which finds the workspace made.
      }
      reloadMe();
      const verified = meState.status === "ready" && meState.me.mfaVerified;
      navigate(verified ? "/onboarding/funder/brand" : signInPath("/onboarding/funder/brand", "mfa"));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="u-display-flex u-flex-direction-column u-gap-sp-3" onSubmit={submit} aria-labelledby={headingId}>
      {joiningWith && <p className="small muted">{t("loops.quickStart.joiningWith", { name: joiningWith })}</p>}
      <Field id={`${headingId}-name`} label={t("loops.quickStart.organizationName")} required help={t("loops.quickStart.organizationNameHelp")} error={problemFor(error, "displayName")}>
        <input id={`${headingId}-name`} className="inp" value={name} onChange={(e) => setName(e.target.value)} autoComplete="organization" />
      </Field>
      <Field id={`${headingId}-handle`} label={t("loops.quickStart.publicHandle")} help={t("loops.quickStart.publicHandleHelp", { handle: handleValue || t("loops.quickStart.yourHandle") })} error={problemFor(error, "handle")}>
        <input
          id={`${headingId}-handle`}
          className="inp mono"
          value={handleValue}
          onChange={(e) => {
            setHandleTouched(true);
            setHandle(e.target.value.toLowerCase());
          }}
        />
      </Field>
      {error ? <ErrorBanner error={error} title={t("loops.quickStart.notCreated")} /> : null}
      <div>
        <button type="submit" className="btn btn-primary" disabled={busy || !name.trim() || handleValue.length < 3} title={!name.trim() || handleValue.length < 3 ? fillRequiredLabel() : undefined}>
          {busy ? t("loops.quickStart.creating") : t("loops.quickStart.create")}
          <ArrowRight className="ic" aria-hidden="true" />
        </button>
      </div>
      <p className="small muted">{t("loops.quickStart.free")}</p>
    </form>
  );
}
