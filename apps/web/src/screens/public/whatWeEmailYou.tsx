// SPDX-License-Identifier: AGPL-3.0-only
// "What we email you": the opt-in Monday digests for the signed-in person in one workspace, each
// off until they turn it on, with a preview of next Monday's email. Shown in the digest settings
// beside the notifications list and in the applicant workspace's Settings (the same choices).
import { Eye, EyeOff, Mail, MailX } from "lucide-react";
import { useState } from "react";
import { mondayLabel, type DigestChoice, type DigestPreview, type DigestSettings } from "../../api/digests.ts";
import { useDigestsApi, useDigestsQuery } from "../../api/digestsHooks.ts";
import { ErrorBanner, SaveNote } from "../../components/ui.tsx";

import { translator } from "../../i18n/index.tsx";

const t = translator("public");
function Preview({ preview }: { preview: DigestPreview }) {
  if (!preview.willSend || !preview.text) {
    return (
      <p className="small muted" role="status">
        {t("whatWeEmailYou.nothingNewToSendYet", { sendsOn: mondayLabel(preview.sendsOn) })}
      </p>
    );
  }
  return (
    <div className="u-border-1px-solid-og-gray-200 u-r-sm u-background-og-gray-50 u-padding-sp-3-14px u-display-flex u-flex-direction-column u-gap-sp-2" role="region" aria-label={t("whatWeEmailYou.previewOfEmail", { label: preview.label })}>
      <div className="small">
        <span className="muted">{t("whatWeEmailYou.subject")} </span>
        <strong>{preview.subject}</strong>
      </div>
      <div className="mono u-white-space-pre-wrap u-overflow-wrap-anywhere u-max-height-320px u-overflow-y-auto" tabIndex={0}>
        {preview.text}
      </div>
    </div>
  );
}

function Choice({ workspaceId, choice, nextSendOn, onChange }: { workspaceId: string; choice: DigestChoice; nextSendOn: string; onChange: (next: DigestSettings) => void }) {
  const api = useDigestsApi();
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState<unknown>(null);
  const [preview, setPreview] = useState<DigestPreview | null>(null);
  const [showing, setShowing] = useState(false);
  const [loading, setLoading] = useState(false);
  const id = `digest-${choice.key}`;

  const toggle = async () => {
    setState("saving");
    setError(null);
    try {
      onChange(await api.save(workspaceId, { [choice.key]: !choice.on }));
      setState("saved");
      if (choice.on) setShowing(false);
    } catch (e) {
      setError(e);
      setState("idle");
    }
  };
  const showPreview = async () => {
    if (showing) return setShowing(false);
    setLoading(true);
    setError(null);
    try {
      setPreview(await api.preview(workspaceId, choice.key));
      setShowing(true);
    } catch (e) {
      setError(e);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="u-display-flex u-flex-direction-column u-gap-sp-2">
      <div className="row u-justify-content-space-between u-gap-sp-3 u-align-items-flex-start">
        <div className="u-display-flex u-flex-direction-column u-gap-2px">
          <strong id={id}>{choice.label}</strong>
          <span className="small muted" id={`${id}-d`}>
            {choice.description}
          </span>
          <span className="small" role="status">
            {choice.on ? <Mail className="ic ic-sm" aria-hidden="true" /> : <MailX className="ic ic-sm" aria-hidden="true" />} {choice.on ? t("whatWeEmailYou.onNextEmailIfThere", { nextSendOn: mondayLabel(nextSendOn) }) : t("whatWeEmailYou.off")}
          </span>
        </div>
        <button type="button" className={`tog${choice.on ? " on" : ""}`} role="switch" aria-checked={choice.on} aria-labelledby={id} aria-describedby={`${id}-d`} disabled={state === "saving"} onClick={() => void toggle()}></button>
      </div>
      {choice.on ? (
        <div className="row u-gap-sp-2">
          <button type="button" className="btn btn-sm btn-ghost" aria-expanded={showing} disabled={loading} onClick={() => void showPreview()}>
            {showing ? <EyeOff className="ic" aria-hidden="true" /> : <Eye className="ic" aria-hidden="true" />}
            {showing ? t("whatWeEmailYou.hideThePreview") : t("whatWeEmailYou.previewNextMondaySEmail")}
          </button>
          <SaveNote state={state} />
        </div>
      ) : null}
      {showing && preview ? <Preview preview={preview} /> : null}
      {error ? <ErrorBanner error={error} title={t("whatWeEmailYou.thatDidNotWork")} /> : null}
    </div>
  );
}

/** The section itself, for one workspace. Renders nothing when the person is offered no digest there. */
export function WhatWeEmailYou({ workspaceId, heading = "h3" }: { workspaceId: string; heading?: "h2" | "h3" }) {
  const query = useDigestsQuery((api) => api.settings(workspaceId), [workspaceId]);
  if (query.status === "loading") return <p className="small muted">{t("whatWeEmailYou.loadingWhatWeEmailYou")}</p>;
  if (query.status === "error") return <ErrorBanner error={query.error} onRetry={query.reload} title={t("whatWeEmailYou.whatWeEmailYouCould")} />;
  const settings = query.data;
  if (!settings.digests.length) return null;
  const H = heading;
  return (
    <section className="u-display-flex u-flex-direction-column u-gap-sp-3" aria-labelledby={`wwe-${workspaceId}`}>
      <div>
        <H className="fs-lg" id={`wwe-${workspaceId}`}>
          {t("whatWeEmailYou.whatWeEmailYou")}
        </H>
        <p className="small muted">{t("whatWeEmailYou.weeklyEmailsYouChooseOn")}</p>
      </div>
      {!settings.emailAvailable ? <p className="small muted">{t("whatWeEmailYou.emailIsNotSetUp")}</p> : null}
      {settings.digests.map((c) => (
        <Choice key={c.key} workspaceId={workspaceId} choice={c} nextSendOn={settings.nextSendOn} onChange={query.set} />
      ))}
    </section>
  );
}

/** As a card, for the workspace Settings screen. */
export function WhatWeEmailYouCard({ workspaceId }: { workspaceId: string }) {
  return (
    <div className="card" id="digests">
      <div className="card-b">
        <WhatWeEmailYou workspaceId={workspaceId} heading="h2" />
      </div>
    </div>
  );
}
