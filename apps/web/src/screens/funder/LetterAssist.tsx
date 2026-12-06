// SPDX-License-Identifier: AGPL-3.0-only
// Communications → draft a letter from a saved template with the assistant. The draft appears
// here for the person to read and copy; it is never written into the template, saved as a version
// or sent. Rendered only when the install has the assistant switched on.
import { useEffect, useState } from "react";
import { Bot, Sparkles } from "lucide-react";
import type { LetterDraft } from "../../api/funderFull.ts";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import { CopyButton } from "../../components/CopyButton.tsx";
import { quotaSpent, QuotaSpentNote } from "../../components/launch.tsx";
import { ErrorBanner } from "../../components/ui.tsx";
import { t } from "./i18n.ts";

// The value is what the assistant is told (English, a machine input); the label is what people read.
const PURPOSES = () =>
  [
    ["decision", t("letterAssist.purpose.decision")],
    ["award", t("letterAssist.purpose.award")],
    ["decline", t("letterAssist.purpose.decline")],
    ["revision request", t("letterAssist.purpose.revision")],
    ["reminder", t("letterAssist.purpose.reminder")],
  ] as const;

export function LetterAssistant({ templateId, templateName }: { templateId: string; templateName: string }) {
  const status = useApiQuery((api) => api.assistStatus(), []);
  const [purpose, setPurpose] = useState<string>("decision");
  const [tone, setTone] = useState("");
  const [draft, setDraft] = useState<LetterDraft | null>(null);
  const write = useApiMutation((api) => api.assistDraftLetter(templateId, { purpose, ...(tone.trim() ? { tone: tone.trim() } : {}) }));
  const reset = write.reset;
  // A draft belongs to the template it was written from.
  useEffect(() => {
    setDraft(null);
    reset();
  }, [templateId, reset]);
  if (!status.data?.enabled) return null;
  const quota = draft?.quota ?? status.data.quota;
  const spent = quotaSpent(quota);

  return (
    <section className="assist" aria-labelledby="letter-assist-h">
      <div className="hd">
        <Sparkles className="ic u-c-agent" aria-hidden="true" />
        <h4 id="letter-assist-h">{t("letterAssist.assistant")}</h4>
        <span className="draft-mark">{t("letterAssist.draftReviewBeforeUse")}</span>
        {quota && (
          <span className="quota">
            {t("letterAssist.ofThisMonth", { used: quota.used, limit: quota.limit })}
          </span>
        )}
      </div>
      <div className="u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-sp-3 fs-sm">
        <p className="muted small">{t("letterAssist.draftsALetterFrom", { templateName })}</p>
        <div className="row wrap u-gap-sp-3 u-align-items-flex-end">
          <div className="fld u-flex-0-1-200px">
            <label className="lbl" htmlFor="letter-assist-purpose">
              {t("letterAssist.purpose")}
            </label>
            <select id="letter-assist-purpose" className="sel" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              {PURPOSES().map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="fld u-flex-1-1-220px">
            <label className="lbl" htmlFor="letter-assist-tone">
              {t("letterAssist.toneOptional")}
            </label>
            <input id="letter-assist-tone" className="inp" value={tone} maxLength={120} placeholder={t("letterAssist.warmAndPlain")} onChange={(e) => setTone(e.target.value)} />
          </div>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={spent || write.state === "saving"}
            onClick={async () => {
              const r = await write.run();
              if (r) setDraft(r);
            }}
          >
            {write.state === "saving" ? t("letterAssist.drafting") : t("letterAssist.draftALetter")}
          </button>
        </div>
        {spent && <QuotaSpentNote resetsAt={quota?.resetsAt} />}
        {write.error !== null && <ErrorBanner error={write.error} title={t("letterAssist.theAssistantCouldNot")} />}
        {draft && (
          <div className="u-border-1px-dashed-s-agent-fg u-r-sm u-padding-14px-sp-4 u-bg-agent u-display-flex u-flex-direction-column u-gap-sp-2 fs-md" role="group" aria-label={t("letterAssist.letterDraft")}>
            <span className="attrib">
              <Bot className="ic" aria-hidden="true" />
              {t.rich("letterAssist.draftByGmsAssistant", { span: (chunks) => <span className="ag">{chunks}</span> })}
            </span>
            {draft.subject && <div className="b">{draft.subject}</div>}
            <div className="u-white-space-pre-wrap">{draft.body}</div>
            {draft.cautions.length > 0 && (
              <ul className="small muted u-padding-left-18px" aria-label={t("letterAssist.cautions")}>
                {draft.cautions.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
            <div className="row wrap u-gap-10px">
              <CopyButton value={draft.subject ? `${draft.subject}\n\n${draft.body}` : draft.body} what={t("letterAssist.theDraft")} label={t("letterAssist.copyDraft")} className="btn btn-sm btn-primary" />
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => setDraft(null)}>
                {t("letterAssist.discard")}
              </button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
