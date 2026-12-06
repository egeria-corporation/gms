// SPDX-License-Identifier: AGPL-3.0-only
// Funder onboarding at `/onboarding/funder/:step`: organization → brand → team → payments →
// first program. Each step writes through the API as it is completed, so leaving midway keeps
// what was done; the workspace exists from the first step on.
import { useEffect, useState, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link, Navigate, useNavigate, useParams } from "react-router";
import { ArrowLeft, ArrowRight, Check, RefreshCw, TriangleExclamationPoint } from "lucide-react";
import { initialsOf } from "../../api/client.ts";
import { useApiMutation } from "../../api/hooks.ts";
import type { Invitation, WorkspaceRecord } from "../../api/types.ts";
import { useServices } from "../../app/services.tsx";
import { Busy } from "../../auth/RequireAuth.tsx";
import { usePassportFlags } from "../../api/launchHooks.ts";
import { PassportLinkPanel } from "../../components/PassportLinkPanel.tsx";
import { DisabledReason, ErrorBanner, Field, problemFor, savingLabel } from "../../components/ui.tsx";
import { needsSecondStep, SecondStepNotice } from "../../components/SecondStep.tsx";
import { signInPath } from "../../auth/RequireAuth.tsx";
import { checkBrand, isHexColor, suggestOnAccent, SYSTEM_BRAND } from "../../lib/contrast.ts";
import { parseDollars, slugify } from "../../lib/format.ts";
import { markOf } from "./PublicFrame.tsx";

import { translator } from "../../i18n/index.tsx";


const t = translator("public");
/** The steps; each title and hint is read in the current language when it is shown. */
const STEP_TEXT = {
  organization: ["funderOnboarding.steps.organization.title", "funderOnboarding.steps.organization.hint"],
  brand: ["funderOnboarding.steps.brand.title", "funderOnboarding.steps.brand.hint"],
  team: ["funderOnboarding.steps.team.title", "funderOnboarding.steps.team.hint"],
  payments: ["funderOnboarding.steps.payments.title", "funderOnboarding.steps.payments.hint"],
  program: ["funderOnboarding.steps.program.title", "funderOnboarding.steps.program.hint"],
} as const;
const step = (key: keyof typeof STEP_TEXT) => ({
  key,
  get title() {
    return t(STEP_TEXT[key][0]);
  },
  get hint() {
    return t(STEP_TEXT[key][1]);
  },
});
const STEPS = [step("organization"), step("brand"), step("team"), step("payments"), step("program")] as const;
type StepKey = (typeof STEPS)[number]["key"];
const isStep = (v: string | undefined): v is StepKey => STEPS.some((s) => s.key === v);

const FUNDER_ROLES = () => ([
  { value: "program_officer", label: t("funderOnboarding.funderRoles.n0.label") },
  { value: "finance", label: t("funderOnboarding.funderRoles.n1.label") },
  { value: "reviewer", label: t("funderOnboarding.funderRoles.n2.label") },
  { value: "admin", label: t("funderOnboarding.funderRoles.n3.label") },
  { value: "observer", label: t("funderOnboarding.funderRoles.n4.label") },
]);

function StepCard({ title, note, children, footer }: { title: string; note?: string; children: ReactNode; footer: ReactNode }) {
  return (
    <section className="card" aria-labelledby="onboarding-step-title">
      <div className="card-h">
        <h2 className="fs-lg" id="onboarding-step-title">
          {title}
        </h2>
        {note && <span className="muted small">{note}</span>}
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-5">
        {children}
      </div>
      <div className="card-f u-justify-content-space-between">
        {footer}
      </div>
    </section>
  );
}

function BrandPreview({ name, handle, accent, onAccent, logoUrl }: { name: string; handle: string; accent: string; onAccent: string; logoUrl: string }) {
  const { effective } = checkBrand(accent, onAccent);
  return (
    <aside className="u-display-flex u-flex-direction-column u-gap-10px" aria-label={t("funderOnboarding.livePreviewOfYourPublic")}>
      <div className="row u-justify-content-space-between">
        <span className="eyebrow">{t("funderOnboarding.livePreviewPublicPage")}</span>
        <span className="notice">
          <RefreshCw className="ic ic-sm" aria-hidden="true" />
          {t("funderOnboarding.updatesAsYouType")}
        </span>
      </div>
      <div className="pub u-border-1px-solid-line u-r-md u-overflow-hidden fs-md u-line-height-1-5" style={{ "--tenant": effective.accent, "--on-tenant": effective.onAccent } as CSSProperties}>
        <div className="pub-hd">
          <div className="u-padding-0-sp-5">
            <div className="bar u-height-sp-13">
              <div className="lg fs-lg">
                {logoUrl ? <img className="u-height-30px u-width-auto u-r-sm" src={logoUrl} alt="" /> : <span className="mark u-width-30px u-height-30px fs-xs">{markOf(name || t("funderOnboarding.yourOrganization"))}</span>}
                {name || t("funderOnboarding.yourOrganization")}
              </div>
            </div>
            <div className="mission u-padding-sp-3-0-22px u-gap-6px">
              <div className="u-font-family-font-display u-fw-700 fs-2xl text-on-tenant">{name || t("funderOnboarding.yourOrganization")}</div>
              <p className="sub fs-sm text-on-tenant">
                {t("funderOnboarding.yourMissionLineAppearsHere")}
              </p>
            </div>
          </div>
        </div>
        <div className="u-padding-18px-sp-5 u-display-flex u-flex-direction-column u-gap-sp-3 u-bg-surface">
          <div className="u-font-family-font-display u-fw-700 fs-lg u-color-og-navy-dark">{t("funderOnboarding.openOpportunities")}</div>
          <div className="oc u-padding-sp-4 u-gap-sp-2">
            <div className="u-font-family-font-display u-fw-700 fs-lg u-color-og-navy-dark">{t("funderOnboarding.yourFirstOpportunity")}</div>
            <div className="amt fs-lg">
              $25,000 – $100,000
            </div>
            <span className="btn btn-tenant btn-sm u-align-self-flex-start">
              {t("funderOnboarding.apply")}
            </span>
          </div>
        </div>
        <div className="pub-foot u-padding-10px-sp-5 fs-xs">
          <span>{t("funderOnboarding.poweredByAddress", { handle: handle || t("funderOnboarding.yourHandle") })}</span>
        </div>
      </div>
    </aside>
  );
}

/** The workspace this tab is setting up, kept so a reload resumes instead of starting over. */
const RESUME_KEY = "gms.onboarding.funder";
function keptWorkspaceId(): string | null {
  try {
    return window.sessionStorage.getItem(RESUME_KEY);
  } catch {
    return null;
  }
}
function keepWorkspaceId(id: string | null): void {
  try {
    if (id) window.sessionStorage.setItem(RESUME_KEY, id);
    else window.sessionStorage.removeItem(RESUME_KEY);
  } catch {
    // No session storage: a reload starts the steps again, as before.
  }
}

export default function FunderOnboarding() {
  const { step: stepParam } = useParams();
  const navigate = useNavigate();
  const { api, meState, reloadMe } = useServices();
  const [workspace, setWorkspace] = useState<WorkspaceRecord | null>(null);
  // After a reload the workspace made in step one is still there: pick it up again.
  const [resuming, setResuming] = useState(() => keptWorkspaceId() !== null);
  useEffect(() => {
    if (!resuming || workspace || meState.status === "loading") return;
    const id = keptWorkspaceId();
    const mine = meState.status === "ready" && id ? meState.me.workspaces.find((w) => w.id === id && w.kind === "funder" && w.role === "admin") : undefined;
    if (!mine) {
      keepWorkspaceId(null);
      setResuming(false);
      return;
    }
    let live = true;
    api.workspaceRecord(mine.id).then(
      (record) => live && (setWorkspace(record), setResuming(false)),
      () => live && setResuming(false),
    );
    return () => {
      live = false;
    };
  }, [api, meState, resuming, workspace]);
  const [warnings, setWarnings] = useState<string[]>([]);

  // organization
  const [name, setName] = useState("");
  const [handle, setHandle] = useState("");
  const [handleTouched, setHandleTouched] = useState(false);
  // brand
  const [accent, setAccent] = useState<string>(SYSTEM_BRAND.accent);
  const [onAccent, setOnAccent] = useState<string>(SYSTEM_BRAND.onAccent);
  const [logoUrl, setLogoUrl] = useState("");
  // team
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("program_officer");
  const [invited, setInvited] = useState<Invitation[]>([]);
  // program
  const [programName, setProgramName] = useState("");
  const [fiscalYear, setFiscalYear] = useState(String(new Date().getFullYear()));
  const [budget, setBudget] = useState("");
  const [budgetError, setBudgetError] = useState<string | null>(null);
  const [orgProblem, setOrgProblem] = useState<"name" | "handle" | null>(null);
  const [inviteProblem, setInviteProblem] = useState(false);
  const [programProblem, setProgramProblem] = useState(false);

  const passportFlags = usePassportFlags();
  const create = useApiMutation((a) => a.createWorkspace({ kind: "funder", handle, displayName: name.trim() }));
  const saveBrand = useApiMutation((a, id: string) => a.updateWorkspace(id, { brand: { accent, onAccent, ...(logoUrl.trim() ? { logoUrl: logoUrl.trim() } : {}) } }));
  const invite = useApiMutation((a, id: string) => a.createInvitation(id, { email: inviteEmail.trim(), role: inviteRole }));
  const createProgram = useApiMutation(async (a, ws: WorkspaceRecord, budgetMinor: number | null) => {
    // Program routes act in the workspace the client last opened.
    await a.workspace(ws.handle);
    return a.createProgram({ name: programName.trim(), fiscalYear: /^\d{4}$/.test(fiscalYear) ? Number(fiscalYear) : null, budgetAmountMinor: budgetMinor });
  });

  useEffect(() => {
    if (!handleTouched) setHandle(slugify(name).slice(0, 40));
  }, [name, handleTouched]);

  if (!isStep(stepParam)) return <Navigate to="/onboarding/funder/organization" replace />;
  const step = stepParam;
  // Later steps need the workspace the first step creates.
  if (resuming && !workspace) return <Busy />;
  if (step !== "organization" && !workspace) return <Navigate to="/onboarding/funder/organization" replace />;
  // Every later step is an admin action, and an admin needs the second step of sign-in. Workspace
  // pages send the person there on their own; these setup pages are outside them, so do it here.
  if (step !== "organization" && workspace && meState.status === "ready") {
    const membership = meState.me.workspaces.find((m) => m.id === workspace.id);
    if (membership?.requiresMfa && !meState.me.mfaVerified) return <Navigate to={signInPath(`/onboarding/funder/${step}`, "mfa")} replace />;
  }

  const index = STEPS.findIndex((s) => s.key === step);
  const go = (key: StepKey) => navigate(`/onboarding/funder/${key}`);
  const brand = checkBrand(accent, onAccent);
  const email = meState.status === "ready" ? meState.me.email : "";
  const back = (key: StepKey) => (
    <button type="button" className="btn btn-secondary" onClick={() => go(key)}>
      <ArrowLeft className="ic" aria-hidden="true" />
      {t("funderOnboarding.back")}
    </button>
  );

  async function submitOrganization(e: FormEvent) {
    e.preventDefault();
    if (workspace) return go("brand");
    if (!name.trim()) {
      setOrgProblem("name");
      document.getElementById("org-name")?.focus();
      return;
    }
    if (handle.length < 3) {
      setOrgProblem("handle");
      document.getElementById("org-handle")?.focus();
      return;
    }
    setOrgProblem(null);
    const result = await create.run();
    if (!result) return;
    setWorkspace(result.workspace);
    keepWorkspaceId(result.workspace.id);
    reloadMe();
    // The person is the new workspace's admin. Without the second step of sign-in every save from
    // here would be refused, so take them through it now; it comes back to the brand step.
    if (meState.status === "ready" && !meState.me.mfaVerified) return navigate(signInPath("/onboarding/funder/brand", "mfa"));
    go("brand");
  }
  async function submitBrand(e: FormEvent) {
    e.preventDefault();
    if (!workspace || !brand.passes) return;
    const result = await saveBrand.run(workspace.id);
    if (!result) return;
    setWorkspace(result.workspace);
    setWarnings(result.warnings);
    go("team");
  }
  async function submitInvite(e: FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    if (!inviteEmail.trim()) {
      setInviteProblem(true);
      document.getElementById("invite-email")?.focus();
      return;
    }
    setInviteProblem(false);
    const result = await invite.run(workspace.id);
    if (!result) return;
    setInvited((list) => [...list, result]);
    setInviteEmail("");
  }
  async function submitProgram(e: FormEvent) {
    e.preventDefault();
    if (!workspace) return;
    if (!programName.trim()) {
      setProgramProblem(true);
      document.getElementById("first-program-name")?.focus();
      return;
    }
    setProgramProblem(false);
    const minor = budget.trim() ? parseDollars(budget) : null;
    if (budget.trim() && minor === null) return setBudgetError(t("funderOnboarding.enterAnAmountInDollars"));
    setBudgetError(null);
    const program = await createProgram.run(workspace, minor);
    if (program) {
      keepWorkspaceId(null);
      navigate(`/w/${workspace.handle}/programs/${program.id}`);
    }
  }

  return (
    <div className="gms gms-frame">
      <title>{t("funderOnboarding.setUpYourFunderWorkspace", { title: STEPS[index]!.title })}</title>
      <header className="topbar">
        <Link to="/" className="logo">
          <img src="/brand/opengrants-logo-black.png" alt="OpenGrants" />
          <span className="suffix">GMS</span>
        </Link>
        <span className="muted small u-margin-left-sp-2">
          {t("funderOnboarding.setUpYourFunderWorkspace2")}
        </span>
        <div className="row u-margin-left-auto u-gap-sp-1">
          <Link to="/account/agents" className="av">
            <span aria-hidden="true">{initialsOf(email)}</span>
            <span className="sr">{t("funderOnboarding.account", { email })}</span>
          </Link>
        </div>
      </header>
      <main className="main u-flex-1-1-auto u-padding-sp-8-sp-10-sp-12 u-display-flex u-flex-direction-column u-gap-sp-6">
        <div className="ph">
          <div>
            <h1>{step === "brand" ? t("funderOnboarding.brandYourPublicPage") : step === "organization" ? t("funderOnboarding.tellUsWhoIsFunding") : step === "team" ? t("funderOnboarding.inviteYourTeam") : step === "payments" ? t("funderOnboarding.connectPayments") : t("funderOnboarding.createYourFirstProgram")}</h1>
            <div className="meta">
              <span>
                {t("funderOnboarding.stepOf", { step: index + 1, count: STEPS.length })}
              </span>
              <span>·</span>
              <span>{STEPS[index]!.hint}</span>
            </div>
          </div>
          {workspace && (
            <div className="actions">
              <Link to={`/w/${workspace.handle}`} className="btn btn-ghost" onClick={() => keepWorkspaceId(null)}>
                {t("funderOnboarding.finishLater")}
              </Link>
            </div>
          )}
        </div>

        <div className={["u-display-grid u-gap-sp-6 u-align-items-start", step === "brand" ? "u-grid-template-columns-260px-minmax-0-1fr-420px" : "u-grid-template-columns-260px-minmax-0-1fr"].filter(Boolean).join(" ")}>
          <nav className="card u-padding-sp-5" aria-label={t("funderOnboarding.setupSteps")}>
            <div className="eyebrow u-margin-bottom-14px">
              {t("funderOnboarding.setupSteps")}
            </div>
            <ol className="stp-v">
              {STEPS.map((s, i) => (
                <li key={s.key} className={i < index ? "s done" : i === index ? "s on" : "s"} aria-current={i === index ? "step" : undefined}>
                  <span className="n">{i < index ? <Check className="ic ic-sm" role="img" aria-label={t("funderOnboarding.done")} /> : i + 1}</span>
                  <div>
                    <div className="t">{s.title}</div>
                    <div className="d">{s.hint}</div>
                  </div>
                </li>
              ))}
            </ol>
          </nav>

          {step === "organization" && (
            <form onSubmit={submitOrganization} noValidate>
              <StepCard
                title={t("funderOnboarding.organization")}
                footer={
                  <>
                    <span />
                    <button type="submit" className="btn btn-primary" disabled={create.state === "saving"} aria-describedby={create.state === "saving" ? "org-saving" : undefined}>
                      {t("funderOnboarding.continueToBrand")}
                      <ArrowRight className="ic" aria-hidden="true" />
                    </button>
                    {create.state === "saving" && <DisabledReason id="org-saving">{savingLabel()}</DisabledReason>}
                  </>
                }
              >
                {create.error !== null && <ErrorBanner error={create.error} title={t("funderOnboarding.theWorkspaceCouldNotBe")} />}
                <Field id="org-name" label={t("funderOnboarding.organizationName")} required error={orgProblem === "name" ? t("funderOnboarding.enterTheOrganizationName") : null}>
                  <input className="inp" id="org-name" value={name} onChange={(e) => setName(e.target.value)} disabled={!!workspace} required autoComplete="organization" />
                </Field>
                <Field id="org-handle" label={t("funderOnboarding.handle")} required help={t("funderOnboarding.yourPublicPageWillBe", { value: handle || "your-handle" })} error={orgProblem === "handle" ? t("funderOnboarding.handleNeedsThree") : problemFor(create.error, "handle")}>
                  <div className="row u-gap-0">
                    <span className="mono u-height-sp-9 u-display-inline-flex u-align-items-center u-padding-0-10px u-bg-sunk u-border-1px-solid-line u-border-right-0 u-border-radius-r-sm-0-0-r-sm text-ink-500">
                      {t("funderOnboarding.f")}
                    </span>
                    <input
                      className={[problemFor(create.error, "handle") ? "inp mono err" : "inp mono", "u-border-radius-0-r-sm-r-sm-0 fs-md"].filter(Boolean).join(" ")}
                      id="org-handle"
                      value={handle}
                      disabled={!!workspace}
                      onChange={(e) => {
                        setHandleTouched(true);
                        setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""));
                      }}

                      required
                    />
                  </div>
                </Field>
              </StepCard>
            </form>
          )}

          {step === "brand" && workspace && (
            <>
              <form onSubmit={submitBrand} noValidate>
                <StepCard
                  title={t("funderOnboarding.brand")}
                  note={t("funderOnboarding.yourAccentAppearsOnThe")}
                  footer={
                    <>
                      {back("organization")}
                      <button type="submit" className="btn btn-primary" disabled={!brand.passes || saveBrand.state === "saving"} aria-describedby="contrast-result">
                        {t("funderOnboarding.continueToTeam")}
                        <ArrowRight className="ic" aria-hidden="true" />
                      </button>
                    </>
                  }
                >
                  {saveBrand.error !== null && (needsSecondStep(saveBrand.error) ? <SecondStepNotice next="/onboarding/funder/brand" /> : <ErrorBanner error={saveBrand.error} title={t("funderOnboarding.theBrandCouldNotBe")} />)}
                  <div className="fld-row">
                    <Field id="accent" label={t("funderOnboarding.accentColor")} help={t("funderOnboarding.aHexColorSuchAs")}>
                      <div className="row u-gap-10px">
                        <input className="u-width-sp-9 u-height-sp-9 u-padding-0 u-border-1px-solid-line u-r-sm u-flex-none" type="color" aria-label={t("funderOnboarding.pickTheAccentColor")} value={isHexColor(accent) && accent.length === 7 ? accent : SYSTEM_BRAND.accent} onChange={(e) => setAccent(e.target.value.toUpperCase())} />
                        <input className={[isHexColor(accent) ? "inp mono" : "inp mono err", "fs-md"].filter(Boolean).join(" ")} id="accent" value={accent} onChange={(e) => setAccent(e.target.value.trim())} />
                      </div>
                    </Field>
                    <Field id="onaccent" label={t("funderOnboarding.textOnAccent")}>
                      <div className="row u-gap-10px">
                        <input className="u-width-sp-9 u-height-sp-9 u-padding-0 u-border-1px-solid-line u-r-sm u-flex-none" type="color" aria-label={t("funderOnboarding.pickTheTextColor")} value={isHexColor(onAccent) && onAccent.length === 7 ? onAccent : SYSTEM_BRAND.onAccent} onChange={(e) => setOnAccent(e.target.value.toUpperCase())} />
                        <input className={[isHexColor(onAccent) ? "inp mono" : "inp mono err", "fs-md"].filter(Boolean).join(" ")} id="onaccent" value={onAccent} onChange={(e) => setOnAccent(e.target.value.trim())} />
                      </div>
                    </Field>
                  </div>
                  <div id="contrast-result" role="status" aria-live="polite">
                    {brand.passes ? (
                      <span className="help row u-gap-5px text-ok u-fw-700">
                        <Check className="ic ic-sm" aria-hidden="true" />
                        {t("funderOnboarding.contrast1PassesWcagAa", { toFixed: brand.ratio!.toFixed(1) })}
                      </span>
                    ) : (
                      <div className="bnr bnr-warn">
                        <TriangleExclamationPoint className="ic" aria-hidden="true" />
                        <div>
                          <div className="t">{brand.ratio === null ? t("funderOnboarding.enterBothColorsAsHex") : t("funderOnboarding.contrast1TextOnAccent", { toFixed: brand.ratio.toFixed(1) })}</div>
                          <div className="d">{brand.warning}</div>
                          <div className="clears">{t("funderOnboarding.continueStaysDisabledUntilThe")}</div>
                        </div>
                        {isHexColor(accent) && (
                          <button type="button" className="btn btn-sm btn-secondary act" onClick={() => (checkBrand(accent, suggestOnAccent(accent)).passes ? setOnAccent(suggestOnAccent(accent)) : (setAccent(SYSTEM_BRAND.accent), setOnAccent(SYSTEM_BRAND.onAccent)))}>
                            {t("funderOnboarding.useSuggestedPair")}
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <Field id="logo" label={t("funderOnboarding.logoAddress")} help={t("funderOnboarding.anHttpsLinkToAn")}>
                    <input className="inp" id="logo" type="url" value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder={t("funderOnboarding.https")} />
                  </Field>
                </StepCard>
              </form>
              <BrandPreview name={workspace.displayName} handle={workspace.handle} accent={accent} onAccent={onAccent} logoUrl={logoUrl.trim()} />
            </>
          )}

          {step === "team" && workspace && (
            <StepCard
              title={t("funderOnboarding.team")}
              note={t("funderOnboarding.youCanDoThisLater")}
              footer={
                <>
                  {back("brand")}
                  <button type="button" className="btn btn-primary" onClick={() => go("payments")}>
                    {t("funderOnboarding.continueToPayments")}
                    <ArrowRight className="ic" aria-hidden="true" />
                  </button>
                </>
              }
            >
              {warnings.map((w) => (
                <div className="bnr bnr-warn" role="status" key={w}>
                  <TriangleExclamationPoint className="ic" aria-hidden="true" />
                  <div className="d">{w}</div>
                </div>
              ))}
              {invite.error !== null && (needsSecondStep(invite.error) ? <SecondStepNotice next="/onboarding/funder/team" /> : <ErrorBanner error={invite.error} title={t("funderOnboarding.theInvitationCouldNotBe")} />)}
              <form className="u-display-grid u-grid-template-columns-c5cf3425 u-gap-sp-3 u-align-items-end" onSubmit={submitInvite}>
                <Field id="invite-email" label={t("funderOnboarding.email")} error={inviteProblem ? t("funderOnboarding.enterAnEmail") : problemFor(invite.error, "email")}>
                  <input className="inp" id="invite-email" type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} required />
                </Field>
                <Field id="invite-role" label={t("funderOnboarding.role")}>
                  <select className="sel" id="invite-role" value={inviteRole} onChange={(e) => setInviteRole(e.target.value)}>
                    {FUNDER_ROLES().map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <button type="submit" className="btn btn-secondary" disabled={invite.state === "saving"} aria-describedby={invite.state === "saving" ? "invite-saving" : undefined}>
                  {t("funderOnboarding.invite")}
                </button>
                {invite.state === "saving" && <DisabledReason id="invite-saving">{savingLabel()}</DisabledReason>}
              </form>
              <span className="help">{t("funderOnboarding.adminsAndFinanceMustSet")}</span>
              {invited.length > 0 && (
                <ul className="u-display-flex u-flex-direction-column u-gap-6px" aria-label={t("funderOnboarding.invitationsSent")}>
                  {invited.map((i) => (
                    <li key={i.id} className="row u-justify-content-space-between">
                      <span className="b">{i.email}</span>
                      <span className="tag">{t("funderOnboarding.roleInvited", { role: FUNDER_ROLES().find((r) => r.value === i.role)?.label ?? i.role })}</span>
                    </li>
                  ))}
                </ul>
              )}
            </StepCard>
          )}

          {step === "payments" && workspace && (
            <StepCard
              title={t("funderOnboarding.payments")}
              note={t("funderOnboarding.optionalNowAwardsWorkWithout")}
              footer={
                <>
                  {back("team")}
                  <button type="button" className="btn btn-primary" onClick={() => go("program")}>
                    {t("funderOnboarding.continueToFirstProgram")}
                    <ArrowRight className="ic" aria-hidden="true" />
                  </button>
                </>
              }
            >
              <p>
                {t("funderOnboarding.youDoNotNeedPassport")}
                {passportFlags.linking && ` ${t("funderOnboarding.connectOpengrantsPassportOnlyIf")}`}
              </p>
              {passportFlags.linking && <PassportLinkPanel workspaceId={workspace.id} />}
            </StepCard>
          )}

          {step === "program" && workspace && (
            <form onSubmit={submitProgram} noValidate>
              <StepCard
                title={t("funderOnboarding.firstProgram")}
                footer={
                  <>
                    {back("payments")}
                    <button type="submit" className="btn btn-primary" disabled={createProgram.state === "saving"} aria-describedby={createProgram.state === "saving" ? "program-saving" : undefined}>
                      {t("funderOnboarding.createProgramAndFinish")}
                    </button>
                    {createProgram.state === "saving" && <DisabledReason id="program-saving">{savingLabel()}</DisabledReason>}
                  </>
                }
              >
                {createProgram.error !== null && (needsSecondStep(createProgram.error) ? <SecondStepNotice next="/onboarding/funder/program" /> : <ErrorBanner error={createProgram.error} title={t("funderOnboarding.theProgramCouldNotBe")} />)}
                <p>{t("funderOnboarding.aProgramHoldsABudget")}</p>
                <Field id="first-program-name" label={t("funderOnboarding.programName")} required error={programProblem ? t("funderOnboarding.enterAProgramName") : null}>
                  <input className="inp" id="first-program-name" value={programName} onChange={(e) => setProgramName(e.target.value)} placeholder={t("funderOnboarding.communityHealth2027")} required />
                </Field>
                <div className="fld-row">
                  <Field id="first-program-fy" label={t("funderOnboarding.fiscalYear")}>
                    <input className="inp" id="first-program-fy" inputMode="numeric" value={fiscalYear} onChange={(e) => setFiscalYear(e.target.value)} />
                  </Field>
                  <Field id="first-program-budget" label={t("funderOnboarding.budgetUsd")} error={budgetError}>
                    <input className={budgetError ? "inp err" : "inp"} id="first-program-budget" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="1,200,000" />
                  </Field>
                </div>
              </StepCard>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
