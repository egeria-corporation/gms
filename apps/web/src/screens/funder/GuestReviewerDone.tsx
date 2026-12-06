// SPDX-License-Identifier: AGPL-3.0-only
// The guest reviewer's done screen (C4), after their last assigned review is submitted
// (`/review/done?ws=<funder handle>`). It thanks them and, once, offers "Run a review panel for
// your own organization, free": the same workspace creation as funder setup, with their email
// domain as a suggestion only. Dismissible, never shown again after dismissal, and no email
// follows. Shown, clicked, dismissed and created are counted in the GMS's own events.
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { ArrowRight, ClipboardCheck, PartyPopper, Users, X } from "lucide-react";
import type { GuestDone, PanelSuggestion } from "../../api/guestReview.ts";
import { useGuestMembership, useGuestReviewApi, useGuestReviewQuery } from "../../api/guestReviewHooks.ts";
import { useServices } from "../../app/services.tsx";
import { signInPath } from "../../auth/RequireAuth.tsx";
import { ErrorBanner, Field, Loading, problemFor } from "../../components/ui.tsx";
import { slugify } from "../../lib/format.ts";
import { GuestFrame, NotAGuest } from "./GuestReviewerWelcome.tsx";
import { t, useFunderMessages } from "./i18n.ts";

export default function GuestReviewerDone() {
  useFunderMessages();
  const [params] = useSearchParams();
  const guest = useGuestMembership(params.get("ws"));
  const membership = guest.status === "ready" ? guest.membership : null;
  return (
    <GuestFrame title={t("guestReviewerDone.thankYou")} funder={membership?.name ?? null}>
      {guest.status === "loading" && <Loading label={t("guestReviewerDone.openingTheReviewerPortal")} />}
      {guest.status === "ready" && !membership && <NotAGuest />}
      {membership && <Done workspaceId={membership.id} />}
    </GuestFrame>
  );
}

function Done({ workspaceId }: { workspaceId: string }) {
  const query = useGuestReviewQuery((api) => api.done(workspaceId), [workspaceId]);
  if (query.status === "loading") return <Loading label={t("guestReviewerDone.openingTheReviewerPortal")} />;
  if (query.status === "error") return <ErrorBanner error={query.error} onRetry={query.reload} />;
  const d = query.data;
  if (!d.done)
    return (
      <section className="card" aria-labelledby="gd-title">
        <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
          <h1 className="fs-2xl" id="gd-title">
            {t("guestReviewerDone.openCount", { count: d.open })}
          </h1>
          <p className="muted">{t("guestReviewerDone.whenEveryReviewAssigned")}</p>
          <div>
            <Link to={`/review/assignments?ws=${encodeURIComponent(d.funder.handle)}`} className="btn btn-primary">
              <ClipboardCheck className="ic" aria-hidden="true" />
              {t("guestReviewerDone.backToMyAssignments")}
            </Link>
          </div>
        </div>
      </section>
    );
  return (
    <div className="u-display-flex u-flex-direction-column u-gap-sp-5">
      <section className="card" aria-labelledby="gd-title">
        <div className="card-b u-display-flex u-flex-direction-column u-gap-10px">
          <PartyPopper className="ic ic-lg" aria-hidden="true" />
          <h1 id="gd-title" className="fs-2xl">
            {t("guestReviewerDone.thankYouYourReviews")}
          </h1>
          <p>
            {t.rich("guestReviewerDone.youSubmittedFor", { count: d.submitted, name: d.funder.name, link: (chunks) => <Link to={`/review/assignments?ws=${encodeURIComponent(d.funder.handle)}`}>{chunks}</Link> })}
          </p>
        </div>
      </section>
      {d.offer.show && <PanelOffer workspaceId={workspaceId} done={d} />}
    </div>
  );
}

function PanelOffer({ workspaceId, done }: { workspaceId: string; done: GuestDone }) {
  const api = useGuestReviewApi();
  const [state, setState] = useState<"offer" | "form" | "dismissed">("offer");
  // Counted once, when it is first on screen (React runs effects twice in development).
  const counted = useRef(false);
  useEffect(() => {
    if (counted.current) return;
    counted.current = true;
    void api.offer(workspaceId, "shown").catch(() => undefined);
  }, [api, workspaceId]);

  if (state === "dismissed")
    return (
      <p className="small muted" role="status">
        {t("guestReviewerDone.gotItWeWont")}
      </p>
    );
  return (
    <section className="card" aria-labelledby="gd-offer">
      <div className="card-h u-justify-content-space-between">
        <h2 id="gd-offer" className="row fs-lg">
          <Users className="ic" aria-hidden="true" />
          {t("guestReviewerDone.runAReviewPanel")}
        </h2>
        {state === "offer" && (
          <button
            type="button"
            className="iconbtn"
            aria-label={t("guestReviewerDone.dismiss")}
            onClick={() => {
              setState("dismissed");
              void api.offer(workspaceId, "dismissed").catch(() => undefined);
            }}
          >
            <X className="ic ic-md" aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
        {state === "offer" ? (
          <>
            <p>{t("guestReviewerDone.youJustSawHow", { name: done.funder.name })}</p>
            <div className="row u-gap-sp-2">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setState("form");
                  void api.offer(workspaceId, "clicked").catch(() => undefined);
                }}
              >
                {t("guestReviewerDone.setUpMyOrganization")}
                <ArrowRight className="ic" aria-hidden="true" />
              </button>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => {
                  setState("dismissed");
                  void api.offer(workspaceId, "dismissed").catch(() => undefined);
                }}
              >
                {t("guestReviewerDone.notNow")}
              </button>
            </div>
          </>
        ) : (
          <CreateFunder workspaceId={workspaceId} suggestion={done.offer.suggestion} />
        )}
      </div>
    </section>
  );
}

/** Funder setup's first step, here: name and handle, the domain's suggestion filled in for the person to change. */
function CreateFunder({ workspaceId, suggestion }: { workspaceId: string; suggestion: PanelSuggestion | null }) {
  const { api, meState, reloadMe } = useServices();
  const guestApi = useGuestReviewApi();
  const navigate = useNavigate();
  const [name, setName] = useState(suggestion?.name ?? "");
  const [handle, setHandle] = useState(suggestion?.handle ?? "");
  const [handleTouched, setHandleTouched] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const handleValue = handleTouched ? handle : name === suggestion?.name ? (suggestion?.handle ?? "") : slugify(name).slice(0, 40);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || handleValue.length < 3) {
      setTried(true);
      document.getElementById(!name.trim() ? "gd-name" : "gd-handle")?.focus();
      return;
    }
    setTried(false);
    setBusy(true);
    setError(null);
    try {
      const made = await api.createWorkspace({ kind: "funder", handle: handleValue, displayName: name.trim() });
      await guestApi.offer(workspaceId, "created", made.workspace.id).catch(() => undefined);
      reloadMe();
      const verified = meState.status === "ready" && meState.me.mfaVerified;
      // A funder admin needs the second step of sign-in; it comes back to the new workspace.
      navigate(verified ? `/w/${made.workspace.handle}` : signInPath(`/w/${made.workspace.handle}`, "mfa"));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }

  return (
    <form className="u-display-flex u-flex-direction-column u-gap-sp-3" onSubmit={submit} aria-label={t("guestReviewerDone.setUpYourFunder")}>
      <Field id="gd-name" label={t("guestReviewerDone.organizationName")} required help={suggestion ? t("guestReviewerDone.suggestedFromYourEmail", { domain: suggestion.domain }) : t("guestReviewerDone.theNameFundersAnd")} error={tried && !name.trim() ? t("guestReviewerDone.enterTheName") : problemFor(error, "displayName")}>
        <input id="gd-name" className="inp" value={name} onChange={(e) => setName(e.target.value)} autoComplete="organization" />
      </Field>
      <Field id="gd-handle" label={t("guestReviewerDone.publicHandle")} help={t("guestReviewerDone.yourPublicPageWill", { handle: handleValue || t("guestReviewerDone.yourHandle") })} error={tried && handleValue.length < 3 ? t("guestReviewerDone.handleNeedsThree") : problemFor(error, "handle")}>
        <input
          id="gd-handle"
          className="inp"
          value={handleValue}
          onChange={(e) => {
            setHandleTouched(true);
            setHandle(e.target.value.toLowerCase());
          }}
        />
      </Field>
      {error ? <ErrorBanner error={error} title={t("guestReviewerDone.theWorkspaceWasNot")} /> : null}
      <div className="row u-gap-sp-2">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? t("guestReviewerDone.creating") : t("guestReviewerDone.createMyFunderWorkspace")}
        </button>
      </div>
      <p className="small muted">{t("guestReviewerDone.freeYouBecomeIts")}</p>
    </form>
  );
}
