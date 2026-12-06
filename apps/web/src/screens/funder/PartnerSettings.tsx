// SPDX-License-Identifier: AGPL-3.0-only
// Settings → Partners (E4). For a workspace that runs two or more funds (an intermediary): a
// co-branded onboarding link for its funds' grantees and affiliated funders, with a logo it uploads
// and the logo's alt text, and a request to be listed in the partner directory, which an operator
// approves and the workspace can withdraw at any time. Colours on the page it opens come only from
// the theme. Every change is an admin's, in person.
import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { CircleCheck, CircleDashed, CircleX, Handshake, Hourglass, ImageUp, Info, Link2, Link2Off, RefreshCw, Trash2, Undo2 } from "lucide-react";
import { LOGO_MAX_BYTES, LOGO_TYPES, type DirectoryListing, type LogoType, type PartnerSettings as Settings } from "../../api/loops.ts";
import { useLoopsMutation, useLoopsQuery } from "../../api/loopsHooks.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { CopyButton } from "../../components/CopyButton.tsx";
import { FunderShell } from "../../components/shells.tsx";
import { ErrorBanner, Field, Loading, Notice, PageHeader, fillRequiredLabel, problemFor } from "../../components/ui.tsx";
import { formatList } from "@gms/i18n";
import { formatDate } from "../../lib/format.ts";
import { SettingsNav } from "./SettingsPassport.tsx";
import { t, useFunderMessages } from "./i18n.ts";

const LISTING = {
  pending: { icon: Hourglass, cls: "bdg bdg-prog", key: "partnerSettings.listing.status.pending" },
  approved: { icon: CircleCheck, cls: "bdg bdg-ok", key: "partnerSettings.listing.status.approved" },
  rejected: { icon: CircleX, cls: "bdg bdg-dng", key: "partnerSettings.listing.status.rejected" },
  withdrawn: { icon: CircleDashed, cls: "bdg bdg-neutral", key: "partnerSettings.listing.status.withdrawn" },
} as const;

function ListingStatus({ status }: { status: DirectoryListing["status"] }) {
  const s = LISTING[status];
  return (
    <span className={s.cls}>
      <s.icon className="ic" aria-hidden="true" />
      {t(s.key)}
    </span>
  );
}

const base64Of = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).replace(/^data:[^,]*,/, ""));
    r.onerror = () => reject(r.error ?? new Error("read failed"));
    r.readAsDataURL(file);
  });

function LinkCard({ settings, workspaceId, onSaved }: { settings: Settings; workspaceId: string; onSaved: (s: Settings) => void }) {
  const make = useLoopsMutation((api) => api.createOnboardingLink(workspaceId));
  const replace = useLoopsMutation((api) => api.replaceOnboardingLink(workspaceId));
  const revoke = useLoopsMutation((api) => api.revokeOnboardingLink(workspaceId));
  const upload = useLoopsMutation((api, input: { mime: LogoType; contentBase64: string; alt: string }) => api.putLogo(workspaceId, input));
  const removeLogo = useLoopsMutation((api) => api.removeLogo(workspaceId));
  const [file, setFile] = useState<File | null>(null);
  const [alt, setAlt] = useState(settings.link?.logo?.alt ?? "");
  const [local, setLocal] = useState<Record<string, string>>({});
  const link = settings.link;
  const error = make.error ?? replace.error ?? revoke.error ?? removeLogo.error;
  const busy = [make, replace, revoke, upload, removeLogo].some((m) => m.state === "saving");
  const done = (s: Settings | undefined) => s && onSaved(s);

  async function submitLogo(e: FormEvent) {
    e.preventDefault();
    const problems: Record<string, string> = {};
    if (!file && !link?.logo) problems.file = t("partnerSettings.logo.chooseFile");
    if (file && !(LOGO_TYPES as readonly string[]).includes(file.type)) problems.file = t("partnerSettings.logo.wrongType");
    if (file && file.size > LOGO_MAX_BYTES) problems.file = t("partnerSettings.logo.tooLarge");
    if (!alt.trim()) problems.alt = t("partnerSettings.logo.altRequired");
    setLocal(problems);
    if (Object.keys(problems).length || !file) return;
    done(await upload.run({ mime: file.type as LogoType, contentBase64: await base64Of(file), alt: alt.trim() }));
    setFile(null);
  }

  return (
    <section className="card" aria-labelledby="partner-link">
      <div className="card-h">
        <h2 id="partner-link" className="row fs-lg">
          <Link2 className="ic" aria-hidden="true" />
          {t("partnerSettings.link.title")}
        </h2>
        {link && <span className="small muted">{t("partnerSettings.link.joined", { count: link.joined })}</span>}
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-14px">
        <p className="small muted">{t("partnerSettings.link.intro")}</p>
        {error !== null && <ErrorBanner error={error} />}
        {!link ? (
          <div>
            <button type="button" className="btn btn-primary" disabled={busy || !settings.canChange} onClick={async () => done(await make.run())}>
              <Link2 className="ic" aria-hidden="true" />
              {t("partnerSettings.link.make")}
            </button>
          </div>
        ) : (
          <>
            <Field id="partner-link-url" label={t("partnerSettings.link.url")} help={t("partnerSettings.link.urlHelp")}>
              <div className="row u-gap-sp-2">
                <input id="partner-link-url" className="inp mono u-flex-1" readOnly value={link.url} />
                <CopyButton value={link.url} what={t("partnerSettings.link.url")} />
              </div>
            </Field>
            <div className="row u-gap-sp-2 u-flex-wrap-wrap">
              <Link to={`/join/${link.token}`} className="btn btn-secondary">
                {t("partnerSettings.link.open")}
              </Link>
              <button type="button" className="btn btn-secondary" disabled={busy || !settings.canChange} onClick={async () => done(await replace.run())}>
                <RefreshCw className="ic" aria-hidden="true" />
                {t("partnerSettings.link.replace")}
              </button>
              <button type="button" className="btn btn-secondary" disabled={busy || !settings.canChange} onClick={async () => done(await revoke.run())}>
                <Link2Off className="ic" aria-hidden="true" />
                {t("partnerSettings.link.turnOff")}
              </button>
            </div>
            <form className="u-display-flex u-flex-direction-column u-gap-sp-3 u-border-top-1px-solid-og-gray-200 u-padding-top-14px" onSubmit={submitLogo} noValidate aria-labelledby="partner-logo">
              <h3 className="fs-md" id="partner-logo">
                {t("partnerSettings.logo.title")}
              </h3>
              {upload.error !== null && <ErrorBanner error={upload.error} title={t("partnerSettings.logo.notSaved")} />}
              {link.logo && (
                <div className="row u-gap-sp-3 u-align-items-center">
                  <img className="u-max-height-sp-14 u-max-width-200px u-width-auto u-object-fit-contain u-border-1px-solid-og-gray-200 u-r-sm u-padding-sp-1 u-background-og-white" src={link.logo.url} alt={link.logo.alt} />
                  <button type="button" className="btn btn-sm btn-secondary" disabled={busy || !settings.canChange} onClick={async () => done(await removeLogo.run())}>
                    <Trash2 className="ic" aria-hidden="true" />
                    {t("partnerSettings.logo.remove")}
                  </button>
                </div>
              )}
              <Field id="partner-logo-file" label={link.logo ? t("partnerSettings.logo.replaceFile") : t("partnerSettings.logo.file")} help={t("partnerSettings.logo.fileHelp")} error={local.file ?? problemFor(upload.error, "contentBase64")}>
                <input id="partner-logo-file" type="file" accept={LOGO_TYPES.join(",")} onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
              </Field>
              <Field id="partner-logo-alt" label={t("partnerSettings.logo.alt")} required help={t("partnerSettings.logo.altHelp")} error={local.alt ?? problemFor(upload.error, "alt")}>
                <input id="partner-logo-alt" className="inp" value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} />
              </Field>
              <div>
                <button type="submit" className="btn btn-primary" disabled={busy || !settings.canChange || !file} title={!file ? fillRequiredLabel() : undefined}>
                  <ImageUp className="ic" aria-hidden="true" />
                  {upload.state === "saving" ? t("partnerSettings.logo.uploading") : t("partnerSettings.logo.upload")}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </section>
  );
}

function DirectoryCard({ settings, workspaceId, onSaved }: { settings: Settings; workspaceId: string; onSaved: () => void }) {
  const listing = settings.listing;
  const [region, setRegion] = useState(listing?.region ?? "");
  const ask = useLoopsMutation((api, r: string) => api.requestListing(workspaceId, r));
  const withdraw = useLoopsMutation((api) => api.withdrawListing(workspaceId));
  const open = listing && (listing.status === "pending" || listing.status === "approved");
  const busy = ask.state === "saving" || withdraw.state === "saving";

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (await ask.run(region.trim())) onSaved();
  }

  return (
    <section className="card" aria-labelledby="partner-directory">
      <div className="card-h">
        <h2 id="partner-directory" className="row fs-lg">
          <Handshake className="ic" aria-hidden="true" />
          {t("partnerSettings.listing.title")}
        </h2>
        {listing && <ListingStatus status={listing.status} />}
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
        <p className="small muted">{t.rich("partnerSettings.listing.intro", { link: (chunks) => <Link to="/partners">{chunks}</Link> })}</p>
        {(ask.error ?? withdraw.error) !== null && <ErrorBanner error={ask.error ?? withdraw.error} />}
        {listing?.status === "pending" && <Notice tone="info" title={t("partnerSettings.listing.pendingNote", { date: formatDate(listing.submittedAt) })} />}
        {listing?.status === "approved" && <Notice tone="ok" title={t("partnerSettings.listing.approvedNote", { region: listing.region })} />}
        {listing?.status === "rejected" && (
          <Notice tone="warn" title={t("partnerSettings.listing.rejectedNote")}>
            {listing.decisionReason}
          </Notice>
        )}
        {open ? (
          <div>
            <button type="button" className="btn btn-secondary" disabled={busy || !settings.canChange} onClick={async () => (await withdraw.run()) && onSaved()}>
              <Undo2 className="ic" aria-hidden="true" />
              {listing!.status === "approved" ? t("partnerSettings.listing.withdraw") : t("partnerSettings.listing.withdrawRequest")}
            </button>
          </div>
        ) : (
          <form className="u-display-flex u-flex-direction-column u-gap-sp-3" onSubmit={submit} noValidate>
            <Field id="partner-region" label={t("partnerSettings.listing.region")} required help={t("partnerSettings.listing.regionHelp")} error={problemFor(ask.error, "region")}>
              <input id="partner-region" className="inp" value={region} maxLength={100} onChange={(e) => setRegion(e.target.value)} />
            </Field>
            <div>
              <button type="submit" className="btn btn-primary" disabled={busy || !settings.canChange || region.trim().length < 2} title={region.trim().length < 2 ? fillRequiredLabel() : undefined}>
                {t("partnerSettings.listing.ask")}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}

export default function PartnerSettings() {
  useFunderMessages();
  const ws = useWorkspace("funder");
  const base = `/w/${ws.handle}`;
  const isAdmin = (ws.member.role ?? "admin") === "admin";
  const query = useLoopsQuery((api) => (isAdmin ? api.partnerSettings(ws.id) : Promise.resolve(null)), [ws.id, isAdmin]);
  const [version, setVersion] = useState(0);
  const s = query.status === "ready" ? query.data : null;

  return (
    <FunderShell active="Settings">
      <title>{t("partnerSettings.pageTitle", { name: ws.name })}</title>
      <main className="main">
        <PageHeader crumbs={[{ label: ws.name, to: base }, { label: t("partnerSettings.settings") }, { label: t("partnerSettings.title") }]} title={t("partnerSettings.settings")} />
        <div className="u-display-grid u-grid-template-columns-220px-minmax-0-1fr u-gap-sp-5 u-align-items-start">
          <SettingsNav base={base} active="partners" />
          <div className="u-display-flex u-flex-direction-column u-gap-sp-5">
            <section className="card" aria-labelledby="partner-intro">
              <div className="card-b row u-gap-sp-3 u-align-items-flex-start">
                <Handshake className="ic ic-md" aria-hidden="true" />
                <div>
                  <h2 className="fs-lg" id="partner-intro">
                    {t("partnerSettings.title")}
                  </h2>
                  <p className="small muted">{t("partnerSettings.intro")}</p>
                </div>
              </div>
            </section>
            {!isAdmin && <Notice tone="neu" title={t("partnerSettings.adminsOnly")} />}
            {query.status === "loading" && <Loading />}
            {query.status === "error" && <ErrorBanner error={query.error} onRetry={query.reload} />}
            {s && !s.eligible && (
              <Notice tone="neu" title={t("partnerSettings.notEligible", { count: s.minFunds })}>
                {t.rich("partnerSettings.notEligibleNote", { count: s.funds.length, link: (chunks) => <Link to={`${base}/settings/funds`}>{chunks}</Link> })}
              </Notice>
            )}
            {s && s.eligible && (
              <>
                <p className="small muted row u-gap-6px">
                  <Info className="ic ic-sm" aria-hidden="true" />
                  {t("partnerSettings.fundsShown", { funds: formatList(t.locale, s.funds.map((f) => f.name)) })}
                </p>
                <LinkCard key={`link-${version}`} settings={s} workspaceId={ws.id} onSaved={(next) => (query.set(next), setVersion((v) => v + 1))} />
                <DirectoryCard key={`dir-${version}-${s.listing?.status ?? "none"}`} settings={s} workspaceId={ws.id} onSaved={() => (query.reload(), setVersion((v) => v + 1))} />
              </>
            )}
          </div>
        </div>
      </main>
    </FunderShell>
  );
}
