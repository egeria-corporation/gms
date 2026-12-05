// SPDX-License-Identifier: AGPL-3.0-only
// Google Workspace for a funder: connect and disconnect (Settings → Integrations), export a letter
// or agreement to a Drive folder the person picks, and directory suggestions when inviting.
// The GMS holds `drive.file` and directory read only; see docs/connectors.md.
import { useEffect, useRef, useState } from "react";
import { Navigate, useLocation } from "react-router";
import { CircleCheck, FolderUp, Plug } from "lucide-react";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import { useAppConfig } from "../../api/launchHooks.ts";
import type { DirectoryPerson, DriveExport, DriveExportKind } from "../../api/launch.ts";
import { useLaunchApi, useLaunchMutation } from "../../api/launchHooks.ts";
import { ErrorBanner, Notice } from "../../components/ui.tsx";
import { env } from "../../env.ts";
import { leaveTo } from "../../lib/browser.ts";
import { pickDriveFolder, type PickedFolder, type PickerConfig } from "../../lib/googlePicker.ts";
import { useExtrasMessages, translator } from "../../i18n/index.tsx";
import { t, useFunderMessages } from "./i18n.ts";

const extras = translator("extras");

/** `/w/:handle/settings/connectors`: a provider sends the person back here. Confirm the connection, then open Connected apps. */
export function ConnectorReturn() {
  useFunderMessages();
  useExtrasMessages();
  const { search } = useLocation();
  const returned = new URLSearchParams(search).get("connected") === "google_workspace";
  const connect = useApiMutation((api) => api.connectConnector("google_workspace"));
  const [settled, setSettled] = useState(!returned);
  const started = useRef(false);
  const run = connect.run;
  useEffect(() => {
    if (!returned || started.current) return;
    started.current = true;
    void run().finally(() => setSettled(true));
  }, [returned, run]);
  if (!settled) {
    return (
      <>
        <title>{extras("connectedApps.pageTitle")}</title>
        <div className="gms gms-frame" aria-busy="true" />
      </>
    );
  }
  return <Navigate to="../apps" relative="path" replace />;
}

/** The Google Workspace row of Settings → Integrations. */
export function GoogleWorkspaceCard() {
  const status = useApiQuery((api) => api.getConnector("google_workspace"), []);
  const connect = useApiMutation((api) => api.connectConnector("google_workspace"));
  const disconnect = useApiMutation((api) => api.disconnectConnector("google_workspace"));
  const c = status.data;
  const set = status.set;

  // Back from Google's sign-in: ask once whether the connection is now active.
  const location = useLocation();
  const returned = useRef(new URLSearchParams(location.search).get("connected") === "google_workspace");
  const run = connect.run;
  useEffect(() => {
    if (!returned.current) return;
    returned.current = false;
    void run().then((next) => next && set(next));
  }, [run, set]);

  // The server says outright when it has no Composio connection: no Connect button is offered then.
  const unavailable = useAppConfig().available?.googleWorkspace === false;
  const start = async () => {
    const next = await connect.run();
    if (!next) return;
    set(next);
    if (!next.connected && next.connectUrl) leaveTo(next.connectUrl);
  };
  if (!c) return status.status === "error" ? <ErrorBanner error={status.error} onRetry={status.reload} /> : null;
  const notConfigured = unavailable || c.status === "not_configured" || (connect.error !== null && !c.connected && c.status !== "pending");
  const label = c.connected ? t("googleWorkspace.state.connected") : c.status === "pending" ? t("googleWorkspace.state.pending") : notConfigured ? t("googleWorkspace.state.notConfigured") : t("googleWorkspace.state.notConnected");

  return (
    <div className="cmt">
      <div className="row wrap" style={{ justifyContent: "space-between" }}>
        <div>
          <div className="b">{t("googleWorkspace.googleWorkspace")}</div>
          <div className="small muted">{t("googleWorkspace.exportLettersAndAgreements")}</div>
        </div>
        <span className={c.connected ? "bdg bdg-ok" : c.status === "pending" ? "bdg bdg-info" : "bdg bdg-neutral"}>
          <Plug className="ic" aria-hidden="true" />
          {label}
        </span>
      </div>
      {disconnect.error !== null && <ErrorBanner error={disconnect.error} />}
      {c.connected ? (
        <div className="row wrap">
          <span className="small muted">{c.scopes.length > 0 ? t("googleWorkspace.access", { scopes: c.scopes.join(", ") }) : t("googleWorkspace.connected")}</span>
          <button type="button" className="btn btn-sm btn-danger" disabled={disconnect.state === "saving"} onClick={async () => (await disconnect.run()) && status.reload()}>
            {t("googleWorkspace.disconnectGoogleWorkspace")}
          </button>
        </div>
      ) : notConfigured ? (
        <Notice tone="neu" title={t("googleWorkspace.notAvailableOnThis")}>
          {t("googleWorkspace.googleWorkspaceNeedsA")}
        </Notice>
      ) : (
        <div className="row wrap">
          <button type="button" className="btn btn-sm btn-secondary" disabled={connect.state === "saving"} onClick={() => void start()}>
            {c.status === "pending" ? t("googleWorkspace.continueToGoogleSign") : t("googleWorkspace.connectGoogleWorkspace")}
          </button>
          {c.status === "pending" && <span className="small muted">{t("googleWorkspace.signInWasStarted")}</span>}
        </div>
      )}
    </div>
  );
}

const pickerConfig = (): PickerConfig | null => (env.googlePickerApiKey && env.googleOAuthClientId ? { apiKey: env.googlePickerApiKey, clientId: env.googleOAuthClientId } : null);

/**
 * "Export to Drive" on a letter or agreement. Shown only while Google Workspace is connected.
 * Google's scripts load when the button is pressed, never before. `pick` and `config` exist so
 * tests can stand in for Google.
 */
export function DriveExportButton({ kind, id, label, pick = pickDriveFolder, config = pickerConfig() }: { kind: DriveExportKind; id: string; label: string; pick?: (config: PickerConfig) => Promise<PickedFolder | null>; config?: PickerConfig | null }) {
  const connector = useApiQuery((api) => api.getConnector("google_workspace"), []);
  const [done, setDone] = useState<(DriveExport & { folder: string }) | null>(null);
  const [asked, setAsked] = useState(false);
  const send = useLaunchMutation(async (api) => {
    if (!config) return null;
    const folder = await pick(config);
    if (!folder) return null;
    const out = await api.exportToDrive(kind, id, folder.id);
    return { ...out, folder: folder.name };
  });
  if (!connector.data?.connected) return null;

  return (
    <div className="col" style={{ gap: "6px", alignItems: "flex-end" }}>
      <button
        type="button"
        className="btn btn-sm btn-ghost"
        aria-label={t("googleWorkspace.exportToDrive", { label })}
        disabled={send.state === "saving"}
        onClick={async () => {
          setAsked(true);
          setDone(null);
          const out = await send.run();
          if (out) setDone(out);
        }}
      >
        <FolderUp className="ic" aria-hidden="true" />
        {t("googleWorkspace.exportToDrive2")}
      </button>
      {asked && !config && (
        <span className="help" role="status">
          {t("googleWorkspace.exportToDriveIs")}
        </span>
      )}
      {send.error !== null && (
        <span className="err-msg" role="alert">
          {send.error instanceof Error ? send.error.message : t("googleWorkspace.theFileWasNot")}
        </span>
      )}
      {done && (
        <span className="notice" role="status">
          <CircleCheck className="ic" aria-hidden="true" />
          {t("googleWorkspace.savedTo", { fileName: done.fileName, folder: done.folder })}{" "}
          {done.url && (
            <a href={done.url} target="_blank" rel="noopener noreferrer">
              {t("googleWorkspace.openInDrive")}
            </a>
          )}
        </span>
      )}
    </div>
  );
}

/**
 * People from the funder's Google directory whose name or address matches what is typed in the
 * invite form. Choosing one fills the address; nobody is invited until the form is sent.
 */
export function DirectorySuggestions({ query, onChoose }: { query: string; onChoose: (person: DirectoryPerson) => void }) {
  const connector = useApiQuery((api) => api.getConnector("google_workspace"), []);
  const api = useLaunchApi();
  const [people, setPeople] = useState<DirectoryPerson[]>([]);
  const connected = connector.data?.connected === true;
  const q = query.trim();
  useEffect(() => {
    if (!connected || q.length < 2) {
      setPeople([]);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      // A directory that cannot be read simply suggests nobody; the address can still be typed.
      api.directorySuggest(q).then(
        (found) => live && setPeople(found.filter((p) => p.email.toLowerCase() !== q.toLowerCase()).slice(0, 5)),
        () => live && setPeople([]),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [api, connected, q]);
  if (people.length === 0) return null;
  return (
    <div className="row wrap" role="group" aria-label={t("googleWorkspace.fromYourGoogleDirectory")} style={{ flexBasis: "100%" }}>
      <span className="small muted">{t("googleWorkspace.fromYourGoogleDirectory2")}</span>
      {people.map((p) => (
        <button key={p.email} type="button" className="btn btn-sm btn-ghost" onClick={() => onChoose(p)}>
          {p.name} · {p.email}
        </button>
      ))}
    </div>
  );
}
