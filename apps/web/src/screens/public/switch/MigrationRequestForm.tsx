// SPDX-License-Identifier: AGPL-3.0-only
// "Request a free migration": a person tells OpenGrants what they use today and roughly how much
// there is to move. The preview shows exactly what will be sent (the email to OpenGrants and the
// confirmation to the person); any edit clears it, so what is sent is always what was last shown.
// The hidden field and the form token protect a form anyone can use; neither is visible.
import { useEffect, useId, useState } from "react";
import { Eye, PencilLine, Send } from "lucide-react";
import { ApiError } from "../../../api/client.ts";
import type { MigrationPastAwards, MigrationPrograms, MigrationRequestInput, MigrationRequestPreview, MigrationRequestSent, MigrationSystem, MigrationTiming } from "../../../api/migrationRequest.ts";
import { useMigrationRequestApi } from "../../../api/migrationRequestHooks.ts";
import { ErrorBanner, Field, Notice, problemFor } from "../../../components/ui.tsx";
import { NOTE_MAX, PAST_AWARD_OPTIONS, PROGRAM_OPTIONS, SYSTEM_OPTIONS, TIMING_OPTIONS, switchText } from "../../../content/switch.ts";

import { intlLocale, translator } from "../../../i18n/index.tsx";

const tr = translator("public");
type Fields = { name: string; email: string; organization: string; system: MigrationSystem | ""; programs: MigrationPrograms | ""; pastAwards: MigrationPastAwards | ""; timing: MigrationTiming | ""; note: string };
type Required = Exclude<keyof Fields, "note">;
const REQUIRED: Record<Required, string> = {
  get name() {
    return tr("migrationRequestForm.required.name");
  },
  get email() {
    return tr("migrationRequestForm.required.email");
  },
  get organization() {
    return tr("migrationRequestForm.required.organization");
  },
  get system() {
    return tr("migrationRequestForm.required.system");
  },
  get programs() {
    return tr("migrationRequestForm.required.programs");
  },
  get pastAwards() {
    return tr("migrationRequestForm.required.pastAwards");
  },
  get timing() {
    return tr("migrationRequestForm.required.timing");
  },
};

const codeOf = (e: unknown) => (e instanceof ApiError ? (e.errors.find((x) => typeof (x as { code?: unknown }).code === "string") as { code: string } | undefined)?.code : undefined);

/** `labelledBy` is the id of the heading the page puts above the form. */
export function MigrationRequestForm({ defaultSystem, labelledBy }: { defaultSystem?: MigrationSystem; labelledBy: string }) {
  const text = switchText();
  const api = useMigrationRequestApi();
  const id = useId().replace(/:/g, "");
  const f = (name: string) => `mig-${id}-${name}`;
  const [fields, setFields] = useState<Fields>({ name: "", email: "", organization: "", system: defaultSystem ?? "", programs: "", pastAwards: "", timing: "", note: "" });
  const [website, setWebsite] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [missing, setMissing] = useState<Partial<Record<Required, string>>>({});
  const [preview, setPreview] = useState<MigrationRequestPreview | null>(null);
  const [sent, setSent] = useState<MigrationRequestSent | null>(null);
  const [busy, setBusy] = useState<"preview" | "send" | null>(null);
  const [error, setError] = useState<unknown>(null);

  const fetchToken = () =>
    api.form().then(
      (t) => (setToken(t.formToken), t.formToken),
      () => null,
    );
  useEffect(() => {
    // Once per form shown.
    void fetchToken();
  }, [api]); // fetchToken only reads `api`

  const set = <K extends keyof Fields>(key: K, value: Fields[K]) => {
    setFields((prev) => ({ ...prev, [key]: value }));
    setPreview(null);
    setError(null);
    if (key in missing) setMissing((m) => ({ ...m, [key]: undefined }));
  };
  const input = (): MigrationRequestInput => ({
    name: fields.name.trim(),
    email: fields.email.trim(),
    organization: fields.organization.trim(),
    system: fields.system as MigrationSystem,
    programs: fields.programs as MigrationPrograms,
    pastAwards: fields.pastAwards as MigrationPastAwards,
    timing: fields.timing as MigrationTiming,
    ...(fields.note.trim() ? { note: fields.note } : {}),
  });
  const fieldError = (key: keyof Fields): string | null => (key === "note" ? null : missing[key]) ?? problemFor(error, key);

  async function doPreview() {
    const gaps = Object.fromEntries((Object.keys(REQUIRED) as Required[]).filter((k) => !fields[k].trim()).map((k) => [k, REQUIRED[k]]));
    setMissing(gaps);
    if (Object.keys(gaps).length) return;
    setBusy("preview");
    setError(null);
    try {
      setPreview(await api.preview(input()));
    } catch (e) {
      setError(e);
    } finally {
      setBusy(null);
    }
  }

  async function doSend() {
    setBusy("send");
    setError(null);
    try {
      const formToken = token ?? (await fetchToken()) ?? undefined;
      setSent(await api.send({ ...input(), website, ...(formToken ? { formToken } : {}) }));
    } catch (e) {
      setError(e);
      // An expired form gets a fresh token, so sending again works.
      if (codeOf(e) === "form_expired") void fetchToken();
    } finally {
      setBusy(null);
    }
  }

  if (sent)
    return (
      <div className="landing-stack u-gap-sp-3">
        <Notice tone="ok" title={tr("migrationRequestForm.requestSent")}>
          {sent.message}
        </Notice>
        {!sent.confirmationSent && (
          <Notice tone="warn" title={tr("migrationRequestForm.theConfirmationEmailCouldNot")}>
            {tr("migrationRequestForm.yourRequestReachedOpengrantsAll", { replyTo: sent.replyTo })}
          </Notice>
        )}
      </div>
    );

  const noteLeft = NOTE_MAX - fields.note.length;
  return (
    <form
      className="card u-padding-sp-6 u-display-flex u-flex-direction-column u-gap-14px u-max-width-760px"
      aria-labelledby={labelledBy}
      noValidate

      onSubmit={(e) => {
        e.preventDefault();
        void (preview ? doSend() : doPreview());
      }}
    >
      <div className="u-display-grid u-grid-template-columns-4af8127d u-gap-sp-3">
        <Field id={f("name")} label={tr("migrationRequestForm.yourName")} required error={fieldError("name")}>
          <input id={f("name")} className="inp" autoComplete="name" maxLength={200} value={fields.name} aria-invalid={!!fieldError("name")} onChange={(e) => set("name", e.target.value)} />
        </Field>
        <Field id={f("email")} label={tr("migrationRequestForm.workEmail")} required error={fieldError("email")}>
          <input id={f("email")} type="email" className="inp" autoComplete="email" maxLength={320} value={fields.email} aria-invalid={!!fieldError("email")} onChange={(e) => set("email", e.target.value)} />
        </Field>
        <Field id={f("organization")} label={tr("migrationRequestForm.organization")} required error={fieldError("organization")}>
          <input id={f("organization")} className="inp" autoComplete="organization" maxLength={200} value={fields.organization} aria-invalid={!!fieldError("organization")} onChange={(e) => set("organization", e.target.value)} />
        </Field>
        <Field id={f("system")} label={tr("migrationRequestForm.currentSystem")} required error={fieldError("system")}>
          <select id={f("system")} className="sel" value={fields.system} aria-invalid={!!fieldError("system")} onChange={(e) => set("system", e.target.value as MigrationSystem)}>
            <option value="">{tr("migrationRequestForm.choose")}</option>
            {SYSTEM_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {text.systemLabel(o)}
              </option>
            ))}
          </select>
        </Field>
        <Field id={f("programs")} label={tr("migrationRequestForm.programsAboutHowMany")} required error={fieldError("programs")}>
          <select id={f("programs")} className="sel" value={fields.programs} aria-invalid={!!fieldError("programs")} onChange={(e) => set("programs", e.target.value as MigrationPrograms)}>
            <option value="">{tr("migrationRequestForm.choose")}</option>
            {PROGRAM_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {text.programsLabel(o.value)}
              </option>
            ))}
          </select>
        </Field>
        <Field id={f("pastAwards")} label={tr("migrationRequestForm.pastAwardsAboutHowMany")} required error={fieldError("pastAwards")}>
          <select id={f("pastAwards")} className="sel" value={fields.pastAwards} aria-invalid={!!fieldError("pastAwards")} onChange={(e) => set("pastAwards", e.target.value as MigrationPastAwards)}>
            <option value="">{tr("migrationRequestForm.choose")}</option>
            {PAST_AWARD_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {text.pastAwardsLabel(o.value)}
              </option>
            ))}
          </select>
        </Field>
        <Field id={f("timing")} label={tr("migrationRequestForm.whenYouHopeToMove")} required error={fieldError("timing")}>
          <select id={f("timing")} className="sel" value={fields.timing} aria-invalid={!!fieldError("timing")} onChange={(e) => set("timing", e.target.value as MigrationTiming)}>
            <option value="">{tr("migrationRequestForm.choose")}</option>
            {TIMING_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {text.timingLabel(o.value)}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <Field
        id={f("note")}
        label={tr("migrationRequestForm.noteOptional")}
        error={fieldError("note")}
        help={
          <>
            {tr("migrationRequestForm.anythingThatHelpsUsPlan", { count: noteLeft.toLocaleString(intlLocale()) })}
          </>
        }
      >
        <textarea id={f("note")} className="ta" maxLength={NOTE_MAX} aria-describedby={fieldError("note") ? `${f("note")}-err` : `${f("note")}-help`} value={fields.note} onChange={(e) => set("note", e.target.value)} />
      </Field>
      {/* The hidden field: people never see it or reach it; a send with anything in it is refused. */}
      <div className="sr" aria-hidden="true">
        <label htmlFor={f("website")}>{tr("migrationRequestForm.leaveThisFieldEmpty")}</label>
        <input id={f("website")} name="website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
      </div>

      {preview ? <PreviewView p={preview} /> : <p className="muted">{tr("migrationRequestForm.previewTheRequestToSee")}</p>}
      {error ? <ErrorBanner error={error} title={preview ? tr("migrationRequestForm.theRequestWasNotSent") : tr("migrationRequestForm.thePreviewCouldNotBe")} /> : null}

      <div className="u-display-flex u-gap-10px u-flex-wrap-wrap">
        {preview ? (
          <>
            <button className="btn btn-primary" type="submit" disabled={busy !== null}>
              <Send className="ic" aria-hidden="true" />
              {busy === "send" ? tr("migrationRequestForm.sending") : tr("migrationRequestForm.sendTheRequest")}
            </button>
            <button className="btn btn-secondary" type="button" disabled={busy !== null} onClick={() => setPreview(null)}>
              <PencilLine className="ic" aria-hidden="true" />
              {tr("migrationRequestForm.edit")}
            </button>
          </>
        ) : (
          <button className="btn btn-primary" type="submit" disabled={busy !== null}>
            <Eye className="ic" aria-hidden="true" />
            {busy === "preview" ? tr("migrationRequestForm.preparing") : tr("migrationRequestForm.previewWhatWillBeSent")}
          </button>
        )}
      </div>
    </form>
  );
}

function PreviewView({ p }: { p: MigrationRequestPreview }) {
  return (
    <section className="u-border-1px-solid-og-gray-200 u-r-sm u-padding-sp-3-14px u-display-flex u-flex-direction-column u-gap-10px u-background-og-gray-50" aria-label={tr("migrationRequestForm.whatWillBeSent")}>
      <dl className="kv fs-md u-overflow-wrap-anywhere">
        <dt>{tr("migrationRequestForm.to")}</dt>
        <dd>{p.to}</dd>
        <dt>{tr("migrationRequestForm.repliesGoTo")}</dt>
        <dd>{p.replyTo}</dd>
        <dt>{tr("migrationRequestForm.subject")}</dt>
        <dd>{p.subject}</dd>
      </dl>
      <div className="u-white-space-pre-wrap u-overflow-wrap-anywhere fs-md u-line-height-1-5 u-color-og-gray-800 u-background-og-white u-border-1px-solid-og-gray-200 u-r-sm u-padding-10px-sp-3" data-testid="migration-email-text">
        {p.text}
      </div>
      {p.numbersRemoved > 0 && (
        <p className="small u-margin-0">
          {tr("migrationRequestForm.numbersRemoved", { count: p.numbersRemoved })}
        </p>
      )}
      <details>
        <summary className="fs-md">{tr("migrationRequestForm.theConfirmationYouWillGet", { to: p.confirmation.to })}</summary>
        <dl className="kv fs-md u-overflow-wrap-anywhere u-margin-top-sp-2">
          <dt>{tr("migrationRequestForm.subject")}</dt>
          <dd>{p.confirmation.subject}</dd>
        </dl>
        <div className="u-white-space-pre-wrap u-overflow-wrap-anywhere fs-md u-line-height-1-5 u-color-og-gray-800 u-background-og-white u-border-1px-solid-og-gray-200 u-r-sm u-padding-10px-sp-3 u-margin-top-sp-2">
          {p.confirmation.text}
        </div>
      </details>
    </section>
  );
}
