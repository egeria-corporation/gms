// SPDX-License-Identifier: AGPL-3.0-only
// The API port the web app talks to. `createHttpApi` calls the GMS Worker with the typed client
// generated from the TypeSpec document (`pnpm --filter @gms/web gen:api`); `createMockApi`
// (mocks/api.ts) implements the same interface in the browser.
import { isLocale, type Key, type Locale } from "@gms/i18n";
import { getLocale, translate } from "../i18n/current.ts";
import createClient, { type Client } from "openapi-fetch";
import type { components, paths } from "./schema.d.ts";
import type {
  CgCompetition,
  Checklist,
  Competition,
  CompetitionInput,
  CreateWorkspaceInput,
  EvaluateInput,
  Evaluation,
  FormInput,
  FormPatch,
  FormRecord,
  FormSummary,
  EmbedWidgetData,
  FunderPageData,
  Invitation,
  InvitationInput,
  Member,
  Opportunity,
  OpportunityInput,
  OpportunityPageData,
  OpportunityPreview,
  OpportunityStatus,
  PassportStatus,
  Program,
  ProgramInput,
  QuickSetupResult,
  Rubric,
  RubricInput,
  SelfDeclaredProfilePatch,
  Stage,
  WorkspaceProfile,
  WorkspaceRecord,
  WorkspaceWrite,
  Brand,
} from "./types.ts";
import type { JsonObject } from "@gms/forms";
import { createHttpFunderApi, type FunderApi } from "./funder.ts";
import type { DraftLanding } from "./invites.ts";
import { createHttpFunderMoneyApi, type FunderMoneyApi } from "./funderMoney.ts";
import { createHttpFunderFullApi, type FunderFullApi } from "./funderFull.ts";
import { createHttpDirectAwardsApi, type DirectAwardsApi } from "./directAwards.ts";
import { createHttpFundsApi, type FundsApi } from "./funds.ts";

export type WorkspaceKind = "funder" | "applicant";

/** One membership of the signed-in person. */
export interface MeWorkspace {
  id: string;
  handle: string;
  name: string;
  kind: WorkspaceKind;
  role: string;
  /** This role must verify a second factor before the workspace opens. */
  requiresMfa: boolean;
}

export interface Me {
  userId: string;
  email: string;
  /** What to call the person: the name on their account, else the first part of their address. */
  displayName?: string | null;
  /** How this session was started. */
  signInMethod?: "passport" | "email";
  /** The language the person chose (docs/i18n.md); null when they never chose. */
  locale?: Locale | null;
  mfaVerified: boolean;
  workspaces: MeWorkspace[];
}

/** What the shells need to draw a workspace. */
export interface Workspace {
  id: string;
  handle: string;
  kind: WorkspaceKind;
  name: string;
  /** Line under the name in the rail, e.g. "Funder workspace · FY2027". */
  sub: string;
  /** Tenant accent; applied only where tenant-* classes and funder chips use it. */
  brand: { accent: string; onAccent: string };
  /** `role` is the membership role key (`admin`, `reviewer` and so on); `title` is how it reads on screen. */
  member: { name: string; initials: string; title: string; role?: string };
  unreadNotifications: number;
  pendingApprovals: number;
}

/** The public lottery check. Organization names are not on it. */
export interface PublicDraw {
  stage: string;
  method: string;
  rules: { slots?: number; budgetMinor?: number; strata?: { key: string; slots: number }[]; alternates: number };
  commit: string;
  beaconRound: number;
  beacon: string | null;
  secret: string | null;
  entries: { id: string; weight?: number; stratum?: string; amountMinor?: number }[];
  poolHash: string | null;
  result: { ordered: string[]; selected: string[]; alternates: { id: string; position: number }[]; rest: string[] } | null;
  waiting: string | null;
  yours: { position: number; outcome: "selected" | "alternate" | "not_drawn" } | null;
}

export interface SelectionRulesView {
  stage: string;
  method: string;
  locked: boolean;
  slots?: number;
  alternates: number;
}

export interface GmsApi extends FunderApi, FunderMoneyApi, FunderFullApi, DirectAwardsApi, FundsApi {
  me(): Promise<Me>;
  /** Save the signed-in person's language; null clears it. */
  savePreferences(input: { locale: Locale | null }): Promise<{ locale: Locale | null }>;
  /**
   * After a Passport sign-in: present the one-time token this session was redeemed from, so that
   * Passport's authenticator counts as this session's second step. `verified: false` is not an
   * error: the app then asks for its own second step when a workspace requires one.
   */
  claimPassportSecondStep(tokenHash: string): Promise<{ verified: boolean }>;
  /** The workspace with this handle, if the caller is a member. Rejects with a 404 ApiError otherwise. */
  workspace(handle: string): Promise<Workspace>;

  // ---- public pages: no sign-in, published fields only ----
  publicFunder(handle: string): Promise<FunderPageData>;
  publicOpportunity(handle: string, slug: string): Promise<OpportunityPageData>;
  /** The public lottery check: commit, beacon, and result. No organization names. */
  publicDraw(handle: string, slug: string): Promise<PublicDraw>;
  selectionRules(competitionId: string, stage: string): Promise<SelectionRulesView>;
  saveSelection(competitionId: string, input: { stage: string; selection: { method: "review" | "lottery" | "review_then_lottery" | "lottery_then_review"; slots?: number; alternates?: number } }): Promise<SelectionRulesView>;
  runSelectionDraw(competitionId: string, input: { stage: string }): Promise<{ result: { selected: string[] } | null }>;
  /** The embeddable apply widget's data. Sent without a token or cookies, whoever is signed in. */
  publicEmbed(handle: string, slug: string): Promise<EmbedWidgetData>;
  /** The CommonGrants competition, with the forms it pins. */
  publicCompetition(id: string): Promise<CgCompetition>;

  // ---- workspace setup ----
  createWorkspace(input: CreateWorkspaceInput): Promise<WorkspaceWrite>;
  workspaceRecord(id: string): Promise<WorkspaceRecord>;
  updateWorkspace(id: string, patch: { displayName?: string; brand?: Brand; settings?: Record<string, unknown> }): Promise<WorkspaceWrite>;
  /** Workspace admins edit the self-declared profile. Rejects with a 409 `profile_from_passport` once the workspace is linked. */
  updateProfile(id: string, patch: SelfDeclaredProfilePatch): Promise<WorkspaceProfile>;
  listMembers(workspaceId: string): Promise<Member[]>;
  createInvitation(workspaceId: string, input: InvitationInput): Promise<Invitation>;
  /** Join the workspace an invitation names. Rejects with a 404 ApiError when the invitation is used, expired or unknown. */
  /** `draft` is set when the invitation was into a draft (api/invites.ts): the page then opens it. */
  acceptInvitation(token: string): Promise<{ workspace: { handle: string; kind: WorkspaceKind; name: string }; role: string; draft?: DraftLanding | null }>;
  passportStatus(workspaceId: string): Promise<PassportStatus>;
  /** `passportOrgId` is needed the first time: the client is verified against that organization before the workspace carries it. */
  linkPassport(workspaceId: string, input: { clientId: string; clientSecret: string; passportOrgId?: string }): Promise<PassportStatus>;
  unlinkPassport(workspaceId: string): Promise<{ linked: boolean }>;

  // ---- the routes below act in the workspace last opened with `workspace()` ----
  listPrograms(): Promise<Program[]>;
  createProgram(input: ProgramInput): Promise<Program>;
  updateProgram(id: string, patch: Partial<ProgramInput>): Promise<Program>;
  listRubrics(): Promise<Rubric[]>;
  createRubric(input: RubricInput): Promise<Rubric>;

  listOpportunities(filter?: { programId?: string; status?: OpportunityStatus }): Promise<Opportunity[]>;
  getOpportunity(id: string): Promise<Opportunity>;
  createOpportunity(input: OpportunityInput): Promise<Opportunity>;
  updateOpportunity(id: string, patch: Partial<OpportunityInput>): Promise<Opportunity>;
  publishOpportunity(id: string, status?: "forecasted" | "open"): Promise<Opportunity>;
  closeOpportunity(id: string): Promise<Opportunity>;
  previewOpportunity(id: string): Promise<OpportunityPreview>;

  listCompetitions(filter?: { opportunityId?: string }): Promise<Competition[]>;
  getCompetition(id: string): Promise<Competition>;
  createCompetition(input: CompetitionInput): Promise<Competition>;
  updateCompetition(id: string, patch: Partial<Omit<CompetitionInput, "opportunityId">>): Promise<Competition>;
  putStages(id: string, stages: Stage[]): Promise<Competition>;
  launchCheck(id: string): Promise<Checklist>;
  openCompetition(id: string): Promise<Competition>;
  closeCompetition(id: string): Promise<Competition>;
  /**
   * Quick setup for an opportunity: a one-stage draft competition from its dates, a starter
   * application form (published, pinned) and a starter rubric. Keeps what the funder set and
   * reuses what an earlier run made. Does not open the competition.
   */
  quickSetup(opportunityId: string): Promise<QuickSetupResult>;

  listForms(): Promise<FormSummary[]>;
  listFormLibrary(): Promise<FormSummary[]>;
  /** The latest version unless `version` is given. */
  getForm(id: string, version?: number): Promise<FormRecord>;
  createForm(input: FormInput): Promise<FormRecord>;
  /** Edits the current draft version. Rejects with a 409 when the latest version is published. */
  updateForm(id: string, patch: FormPatch): Promise<FormRecord>;
  /** Starts the next draft from the latest published version. */
  createFormVersion(id: string): Promise<FormRecord>;
  publishForm(id: string): Promise<FormRecord>;
  testFillForm(id: string, opts?: { version?: number; seed?: number }): Promise<{ response: JsonObject }>;

  evaluateEligibility(input: EvaluateInput): Promise<Evaluation>;
}

/** The API's message in the page's language, when it gave one (`errors[0].detailLocalized`, docs/i18n.md). */
const detailLocalizedOf = (errors: unknown[]): string | null => {
  const first = errors[0] as { detailLocalized?: unknown } | null | undefined;
  return first && typeof first.detailLocalized === "string" && first.detailLocalized.trim() ? first.detailLocalized : null;
};

/**
 * An error answered by the API in the CommonGrants error shape (`{ status, message, errors }`).
 * `message` is what the person reads: the API's `detailLocalized` when the request was in another
 * language and the API has the message in it, else the English `message`; `detail` keeps the English.
 */
export class ApiError extends Error {
  readonly detail: string;
  constructor(
    readonly status: number,
    message: string,
    readonly errors: unknown[] = [],
  ) {
    super(detailLocalizedOf(errors) ?? message);
    this.detail = message;
    this.name = "ApiError";
  }
}

interface Envelope<T> {
  status: number;
  message: string;
  data: T;
}

/** Unwraps a CommonGrants success envelope or throws the CommonGrants error as an ApiError. */
export function unwrap<T>(result: { data?: Envelope<T> | undefined; error?: unknown; response: Response }): T {
  if (result.data && result.response.ok) return result.data.data;
  const e = (result.error ?? {}) as { message?: string; errors?: unknown[] };
  throw new ApiError(result.response.status, e.message ?? `Request failed (${result.response.status})`, e.errors ?? []);
}

export interface HttpApiOptions {
  baseUrl: string;
  /** Returns the current bearer token, or null when signed out. */
  token: () => Promise<string | null>;
  /** Display name for the signed-in person (the API does not hold profile names). */
  identity: () => Promise<{ email: string }>;
  fetch?: typeof fetch;
}

const DEFAULT_BRAND = { accent: "#1F6F8B", onAccent: "#FFFFFF" };

export function initialsOf(name: string): string {
  const parts = name
    .replace(/@.*$/, "")
    .split(/[\s._-]+/)
    .filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? "") : "")).toUpperCase() || "?";
}

/** How each role reads on screen, in the page's language (shared catalog, `role.*`). */
const ROLE_TITLES: Record<string, Key<"shared">> = {
  admin: "role.admin",
  program_officer: "role.program_officer",
  finance: "role.finance",
  reviewer: "role.reviewer",
  external_reviewer: "role.external_reviewer",
  observer: "role.observer",
  auditor: "role.auditor",
  editor: "role.editor",
  viewer: "role.viewer",
  consultant: "role.consultant",
};
export const roleTitle = (role: string) => (ROLE_TITLES[role] ? translate("shared", ROLE_TITLES[role]) : role);

export function createHttpApi(opts: HttpApiOptions): GmsApi & { http: Client<paths> } {
  let workspaceId: string | null = null;
  const http = createClient<paths>({ baseUrl: opts.baseUrl, fetch: opts.fetch ?? ((input) => fetch(input)) });
  http.use({
    async onRequest({ request }) {
      const token = await opts.token();
      if (token) request.headers.set("Authorization", `Bearer ${token}`);
      // A session bearer names its workspace per request; API clients and agents carry it in the token.
      if (workspaceId) request.headers.set("X-GMS-Workspace", workspaceId);
      return request;
    },
  });

  const me = async (): Promise<Me> => {
    const data: components["schemas"]["Models.Me"] = unwrap(await http.GET("/gms/me"));
    return {
      userId: data.userId,
      // The session holds the address; the API echoes it when the token carries one.
      email: data.email ?? (await opts.identity()).email,
      displayName: data.displayName ?? null,
      ...(data.signInMethod ? { signInMethod: data.signInMethod } : {}),
      locale: isLocale(data.locale) ? data.locale : null,
      mfaVerified: data.mfaVerified,
      workspaces: data.workspaces.map((w) => ({ id: w.id, handle: w.handle, name: w.name, kind: w.kind, role: w.role, requiresMfa: w.requiresMfa })),
    };
  };

  const savePreferences = async (input: { locale: Locale | null }): Promise<{ locale: Locale | null }> => {
    const data: components["schemas"]["Models.Preferences"] = unwrap(await http.PUT("/gms/me/preferences", { body: { locale: input.locale } }));
    return { locale: isLocale(data.locale) ? data.locale : null };
  };

  const claimPassportSecondStep = async (tokenHash: string): Promise<{ verified: boolean }> => {
    const token = await opts.token();
    const res = await (opts.fetch ?? fetch)(
      new Request(`${opts.baseUrl}/gms/passport/signin/second-step`, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ tokenHash }),
      }),
    );
    if (!res.ok) return { verified: false };
    const body = (await res.json().catch(() => null)) as { data?: { verified?: unknown } } | null;
    return { verified: body?.data?.verified === true };
  };

  // Routes whose spec models do not yet match what the Worker answers (see types.ts) go through
  // this call, typed by the shapes in types.ts. test/contract.test.ts holds them to the real Worker.
  async function call<T>(method: string, path: string, body?: unknown, list?: false): Promise<T>;
  async function call<T>(method: string, path: string, body: unknown, list: true): Promise<T[]>;
  async function call<T>(method: string, path: string, body?: unknown, list = false): Promise<T | T[]> {
    const token = await opts.token();
    const res = await (opts.fetch ?? fetch)(`${opts.baseUrl}${path}`, {
      method,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(workspaceId ? { "X-GMS-Workspace": workspaceId } : {}),
        ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    const json = (await res.json().catch(() => ({}))) as { data?: T; items?: T[]; message?: string; errors?: unknown[] };
    if (!res.ok) throw new ApiError(res.status, json.message ?? `Request failed (${res.status})`, json.errors ?? []);
    return list ? (json.items ?? []) : (json.data as T);
  }
  const get = <T>(path: string) => call<T>("GET", path);
  const all = <T>(path: string) => call<T>("GET", path, undefined, true);
  const q = (params: Record<string, string | number | undefined>) => {
    const pairs = Object.entries(params).filter((e): e is [string, string | number] => e[1] !== undefined);
    return pairs.length ? `?${pairs.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join("&")}` : "";
  };
  const e = encodeURIComponent;

  return {
    http,
    ...createHttpFunderApi({ baseUrl: opts.baseUrl, fetch: opts.fetch, token: opts.token, workspaceId: () => workspaceId, fail: (status, message, errors) => new ApiError(status, message, errors) }),
    ...createHttpFunderMoneyApi({ baseUrl: opts.baseUrl, fetch: opts.fetch, token: opts.token, workspaceId: () => workspaceId, fail: (status, message, errors) => new ApiError(status, message, errors) }),
    ...createHttpFunderFullApi({ baseUrl: opts.baseUrl, fetch: opts.fetch, token: opts.token, workspaceId: () => workspaceId, fail: (status, message, errors) => new ApiError(status, message, errors) }),
    ...createHttpDirectAwardsApi({ baseUrl: opts.baseUrl, fetch: opts.fetch, token: opts.token, workspaceId: () => workspaceId, fail: (status, message, errors) => new ApiError(status, message, errors) }),
    ...createHttpFundsApi({ baseUrl: opts.baseUrl, fetch: opts.fetch, token: opts.token, workspaceId: () => workspaceId, fail: (status, message, errors) => new ApiError(status, message, errors) }),
    me,
    savePreferences,
    claimPassportSecondStep,
    publicFunder: (handle) => get(`/gms/public/funders/${e(handle)}`),
    // The page's language on the address (the funder's own Spanish where it gave it), so it follows
    // the switcher without a cookie or a Spanish browser; the app remounts its routes on a change.
    publicOpportunity: (handle, slug) => get(`/gms/public/funders/${e(handle)}/opportunities/${e(slug)}?lang=${getLocale()}`),
    publicDraw: (handle, slug) => get(`/gms/public/funders/${e(handle)}/opportunities/${e(slug)}/draw`),
    selectionRules: (competitionId, stage) => get(`/gms/competitions/${e(competitionId)}/selection?stage=${e(stage)}`),
    saveSelection: (competitionId, input) => call("PUT", `/gms/competitions/${e(competitionId)}/selection`, input),
    runSelectionDraw: (competitionId, input) => call("POST", `/gms/competitions/${e(competitionId)}/draw`, input),
    publicEmbed: async (handle, slug) => {
      const res = await (opts.fetch ?? fetch)(`${opts.baseUrl}/gms/public/embed/funders/${e(handle)}/opportunities/${e(slug)}`, { credentials: "omit" });
      const json = (await res.json().catch(() => ({}))) as { data?: EmbedWidgetData; message?: string; errors?: unknown[] };
      if (!res.ok) throw new ApiError(res.status, json.message ?? `Request failed (${res.status})`, json.errors ?? []);
      return json.data as EmbedWidgetData;
    },
    publicCompetition: (id) => get(`/common-grants/competitions/${e(id)}`),

    createWorkspace: (input) => call("POST", "/gms/workspaces", input),
    workspaceRecord: (id) => get(`/gms/workspaces/${e(id)}`),
    updateWorkspace: (id, patch) => call("PATCH", `/gms/workspaces/${e(id)}`, patch),
    updateProfile: (id, patch) => call("PATCH", `/gms/workspaces/${e(id)}/profile`, patch),
    // The Worker answers the member list under `data`; the spec describes a paginated `items`. Read either.
    listMembers: async (id) => {
      const token = await opts.token();
      const res = await (opts.fetch ?? fetch)(`${opts.baseUrl}/gms/workspaces/${e(id)}/members`, { headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(workspaceId ? { "X-GMS-Workspace": workspaceId } : {}) } });
      const json = (await res.json().catch(() => ({}))) as { data?: Member[]; items?: Member[]; message?: string; errors?: unknown[] };
      if (!res.ok) throw new ApiError(res.status, json.message ?? `Request failed (${res.status})`, json.errors ?? []);
      return json.items ?? json.data ?? [];
    },
    createInvitation: (id, input) => call("POST", `/gms/workspaces/${e(id)}/invitations`, input),
    acceptInvitation: async (token) => {
      const r = await call<{ workspace: { handle: string; kind: WorkspaceKind; displayName: string }; role: string; draft?: DraftLanding | null }>("POST", "/gms/invitations/accept", { token });
      return { workspace: { handle: r.workspace.handle, kind: r.workspace.kind, name: r.workspace.displayName }, role: r.role, draft: r.draft ?? null };
    },
    passportStatus: (id) => get(`/gms/workspaces/${e(id)}/passport/status`),
    linkPassport: (id, input) => call("POST", `/gms/workspaces/${e(id)}/passport/link`, input),
    unlinkPassport: (id) => call("DELETE", `/gms/workspaces/${e(id)}/passport/link`),

    listPrograms: () => all("/gms/programs?pageSize=100"),
    createProgram: (input) => call("POST", "/gms/programs", input),
    updateProgram: (id, patch) => call("PATCH", `/gms/programs/${e(id)}`, patch),
    listRubrics: () => all("/gms/rubrics"),
    createRubric: (input) => call("POST", "/gms/rubrics", input),

    listOpportunities: (filter = {}) => all(`/gms/opportunities${q({ pageSize: 100, ...filter })}`),
    getOpportunity: (id) => get(`/gms/opportunities/${e(id)}`),
    createOpportunity: (input) => call("POST", "/gms/opportunities", input),
    updateOpportunity: (id, patch) => call("PATCH", `/gms/opportunities/${e(id)}`, patch),
    publishOpportunity: (id, status) => call("POST", `/gms/opportunities/${e(id)}/publish`, status ? { status } : {}),
    closeOpportunity: (id) => call("POST", `/gms/opportunities/${e(id)}/close`, {}),
    previewOpportunity: (id) => call("POST", `/gms/opportunities/${e(id)}/preview`, {}),

    listCompetitions: (filter = {}) => all(`/gms/competitions${q(filter)}`),
    getCompetition: (id) => get(`/gms/competitions/${e(id)}`),
    createCompetition: (input) => call("POST", "/gms/competitions", input),
    updateCompetition: (id, patch) => call("PATCH", `/gms/competitions/${e(id)}`, patch),
    putStages: (id, stages) => call("PUT", `/gms/competitions/${e(id)}/stages`, { stages }),
    launchCheck: (id) => call("POST", `/gms/competitions/${e(id)}/launch-check`, {}),
    openCompetition: (id) => call("POST", `/gms/competitions/${e(id)}/open`, {}),
    closeCompetition: (id) => call("POST", `/gms/competitions/${e(id)}/close`, {}),
    quickSetup: (opportunityId) => call("POST", `/gms/opportunities/${e(opportunityId)}/quick-setup`, {}),

    listForms: () => all("/gms/forms?pageSize=100"),
    listFormLibrary: () => all("/gms/forms/library?pageSize=100"),
    getForm: (id, version) => get(`/gms/forms/${e(id)}${q({ version })}`),
    createForm: (input) => call("POST", "/gms/forms", input),
    updateForm: (id, patch) => call("PATCH", `/gms/forms/${e(id)}`, patch),
    createFormVersion: (id) => call("POST", `/gms/forms/${e(id)}/versions`, {}),
    publishForm: (id) => call("POST", `/gms/forms/${e(id)}/publish`, {}),
    testFillForm: (id, o = {}) => call("POST", `/gms/forms/${e(id)}/test-fill`, o),

    evaluateEligibility: (input) => call("POST", "/gms/eligibility/evaluate", input),

    async workspace(handle) {
      const [profile, who] = await Promise.all([me(), opts.identity()]);
      const membership = profile.workspaces.find((w) => w.handle === handle);
      if (!membership) throw new ApiError(404, "Workspace not found");
      workspaceId = membership.id;
      const ws: components["schemas"]["Models.Workspace"] = unwrap(
        await http.GET("/gms/workspaces/{id}", { params: { path: { id: membership.id } } }),
      );
      // The bell and the Approvals count. Each is one cheap read; a failure (or a role that may
      // not read approvals) leaves the count at zero and never stops the workspace from opening.
      const count = async (read: () => Promise<number>) => read().catch(() => 0);
      const [unread, pending] = await Promise.all([
        count(async () => Number((await get<{ unread?: number }>("/gms/notifications?unread=true")).unread ?? 0)),
        ws.kind === "funder" ? count(async () => (await all<unknown>("/gms/approvals?status=pending&pageSize=100")).length) : Promise.resolve(0),
      ]);
      return {
        id: ws.id,
        handle: ws.handle,
        kind: ws.kind,
        name: ws.displayName,
        sub: ws.kind === "funder" ? "Funder workspace" : "Applicant workspace",
        brand: { accent: ws.brand?.accent ?? DEFAULT_BRAND.accent, onAccent: ws.brand?.onAccent ?? DEFAULT_BRAND.onAccent },
        member: { name: profile.displayName || who.email, initials: initialsOf(profile.displayName || who.email), title: roleTitle(membership.role), role: membership.role },
        unreadNotifications: unread,
        pendingApprovals: pending,
      };
    },
  };
}
