// SPDX-License-Identifier: AGPL-3.0-only
// The service layer's contract. Every REST route and every MCP tool builds a ServiceContext and
// calls a service function; a service function starts with `authorize(ctx, need)` and is the only
// code that reads or writes data. One layer, one authorization check (CLAUDE.md).
import type { CreationLimiter } from "../lib/rate-limit.ts";
import type { ConsultingStore } from "./consulting.ts";
import type { DirectAwardStore, InvitationLimiter } from "./direct-award-store.ts";
import type { SessionsPort } from "./sessions.ts";
import type { PreferencesPort } from "./preferences.ts";
import type { LlmClient } from "@gms/assist";
import type { AirtableSource, BankFeed, CalendarSync, DriveFiles, FluxxPuller, McpDirectory, SalesforceSource, SheetsSource, SlackAlerts, WorkspaceApps, ZenginePuller } from "@gms/connectors";
import { formatActor, record, type Actor, type LedgerStore } from "@gms/ledger";
import type { Locale } from "@gms/i18n";
import type { Mailer } from "@gms/notify";
import type { FetchLike } from "@gms/passport-client";
import { fanOut, isWebhookEventType, type WebhookStore } from "@gms/webhooks";
import type { Scope, WorkspaceKind } from "../auth/scopes.ts";
import { forbidden } from "../auth/verify.ts";
import { ApiError, notFound } from "../lib/errors.ts";
import { scopeToFunds } from "./fund-scope.ts";
import type { FileStorage, IdentityPort, SecondStepPort, OpenGrantsClient, UserDirectory } from "./ports.ts";
import { RepoError, type Repos } from "./repos/types.ts";

export interface ServiceActor {
  /** `system` and `passport` are never built from a request: jobs and verified Passport webhooks only. */
  kind: "user" | "client" | "delegated" | "system" | "passport";
  userId: string | null;
  clientId: string | null;
  /** The ledger actor: `user:<id>`, `client:<id>` or `user:<id>/client:<id>`. */
  ledger: Actor;
  id: string;
}

export interface ServiceWorkspace {
  id: string;
  kind: WorkspaceKind;
  /** The person's role; null for a client-credentials token. */
  role: string | null;
  /** Consultant / external reviewer restrictions from the membership. */
  memberScope: Record<string, unknown> | null;
}

const named = (v: unknown): boolean => Array.isArray(v) && v.length > 0;

/**
 * A cowriter invited into outside drafts only (services/draft-invitations.ts): a consultant whose
 * membership names outside applications and no built-in one. Every workspace action refuses them
 * unless it lets them in with `cowriter: true` (that draft, its questions and its comments), so a
 * route added later is closed to them until it says otherwise.
 */
export const isOutsideCowriter = (ws: Pick<ServiceWorkspace, "role" | "memberScope">): boolean => ws.role === "consultant" && named(ws.memberScope?.outsideApplicationIds) && !named(ws.memberScope?.applicationIds);

/**
 * The funds a member may see, or null for all of them. A member of a funder workspace whose scope
 * names `fundIds` (a fund advisor: a reviewer or program officer invited as "Advisor for {fund}")
 * sees and acts only on those funds' programs and everything under them; admins, members without
 * `fundIds` and workspace API clients (no role) see every fund. A `fundIds` that is not a list of
 * ids scopes the member to nothing rather than to everything.
 */
export function fundScopeOf(ws: Pick<ServiceWorkspace, "kind" | "role" | "memberScope"> | null): readonly string[] | null {
  if (!ws || ws.kind !== "funder" || ws.role === null || ws.role === "admin") return null;
  const ids = ws.memberScope?.fundIds;
  if (ids === undefined || ids === null) return null;
  return Array.isArray(ids) ? ids.filter((x): x is string => typeof x === "string") : [];
}

export interface ServiceConfig {
  /** GMS_BASE_URL and WEB_BASE_URL, without trailing slashes. */
  baseUrl: string;
  webBaseUrl: string;
  passportBaseUrl: string | null;
  /** Passport's web app, for links a person opens. Never the API address: that answers 404 to a browser. */
  passportWebUrl?: string | null;
  /** PASSPORT_ISSUER: the `iss` of Passport's tokens; the base URL when not set. */
  passportIssuer?: string | null;
  /** CREDENTIALS_ENCRYPTION_KEY; null when the install has not configured Passport linking. */
  credentialsKey: string | null;
  /** Injected in tests (recorded fixtures); the platform `fetch` otherwise. */
  passportFetch?: FetchLike;
  /** The GMS's own Passport client ("OpenGrants GMS"), used for applicant consent; null when not configured. */
  passportClient: { id: string; secret: string } | null;
  /** RESEND_FROM; null when outbound mail is not configured. */
  mailFrom: string | null;
  /** WEBHOOK_SECRET_KEY: encrypts outbound webhook signing secrets; null when not configured. */
  webhookSecretKey?: string | null;
  /** PASSPORT_WEBHOOK_SECRET and RESEND_INBOUND_SECRET, for verifying inbound deliveries. */
  passportWebhookSecret?: string | null;
  resendInboundSecret?: string | null;
  /** The domain inbound replies are addressed to (`thread+<id>@domain`); defaults to the domain of RESEND_FROM. */
  inboundDomain?: string | null;
  /** Mirror accepted awards into Passport (`POST /passport/funders/{orgId}/awards`). Off until Passport serves the route. */
  passportAwardWrite?: boolean;
  /**
   * PASSPORT_APPLICANT_PAYEE_READ. The applicant's Passport consent also asks for `payee:read`, so
   * people see their own payout destination status (bank name and last four) in the GMS. On by
   * default (owner decision, 2026-11-10); set to "false" to keep the consent to the three org scopes.
   */
  applicantPayeeRead?: boolean;
  /** ASSISTANT_ENABLED. When false the assist routes answer 404 and the web app hides its panels. */
  assistantEnabled?: boolean;
  /**
   * PAYMENTS_FACILITATED. When false (the default) the GMS never asks Passport to move money:
   * a tranche is paid outside the GMS and recorded afterwards (resolve mode). Releases are refused.
   */
  facilitatedPayments?: boolean;
  /** ASSISTANT_MODEL when set; the assistant package's default applies otherwise. */
  assistantModel?: string | null;
  /** ASSISTANT_MONTHLY_QUOTA: assistant calls per workspace per month; DEFAULT_MONTHLY_QUOTA (40) when not set. */
  assistantMonthlyQuota?: number | null;
  /** CONSULTING_REQUEST_TO: where "Get help writing this" requests go; `CONSULTING_REQUEST_TO` of @gms/notify when not set. */
  consultingRequestTo?: string | null;
  /** ZERNIO_API_KEY and ZERNIO_WEBHOOK_SECRET; null (social posting hidden) unless both are set. */
  zernio?: { apiKey: string; webhookSecret: string } | null;
}

/** Outbound side effects a service may cause. Each is optional: a missing port degrades, it never throws. */
export interface ServicePorts {
  mailer?: Mailer;
  /** Read-only bank feed for reconciliation (Mercury). */
  bank?: BankFeed;
  /** The funder's Google Workspace through Composio. */
  workspaceApps?: WorkspaceApps;
  /** Import sources through Composio, read-only: Google Sheets and Airtable. */
  sheets?: SheetsSource;
  airtable?: AirtableSource;
  /** Import pullers, read-only with the funder's own credentials: Fluxx and Zengine (one of each per isolate when not set). */
  pullers?: { fluxx: FluxxPuller; zengine: ZenginePuller };
  /** Tool listing for funder-registered MCP servers. */
  mcpDirectory?: McpDirectory;
  /** Connected apps through Composio (v1.12.0): Slack alerts, a person's Google Calendar, an applicant's Google Drive, Salesforce import (read-only). */
  slack?: SlackAlerts;
  calendar?: CalendarSync;
  drive?: DriveFiles;
  salesforce?: SalesforceSource;
  /** Where export bundles and ledger archives are written. */
  exports?: { put(key: string, body: string, contentType: string): Promise<void> };
  /** Binary files in the same EXPORTS bucket, read back by their routes (board dockets). Never public. */
  exportFiles?: FileStorage;
  storage?: FileStorage;
  openGrants?: OpenGrantsClient;
  /** Names and emails for member lists. */
  directory?: UserDirectory;
  /** The model behind the drafting assistant (Anthropic API). */
  llm?: LlmClient;
  /** A person's own sign-in sessions (Supabase Auth). */
  sessions?: SessionsPort;
  /** A person's own preferences (their language); absent, everyone has none and emails go in English. */
  preferences?: PreferencesPort;
  /** Accounts by verified email, for Sign in with Passport (Supabase Auth admin). */
  identity?: IdentityPort;
  /** Passport's authenticator accepted as the second step for one session; absent, the app asks for its own. */
  secondSteps?: SecondStepPort;
  /** Daily workspace-creation counts (Postgres); an in-memory limiter for one isolate otherwise. */
  creationLimiter?: CreationLimiter;
  /** Direct-award invitation emails per funder workspace over a rolling day (Postgres); in memory for one isolate otherwise. */
  invitationLimiter?: InvitationLimiter;
  /** Creating and claiming a direct award, each in one transaction (Postgres); over the repositories otherwise. */
  directAwards?: DirectAwardStore;
  /** Consulting requests counted and recorded in one step (Postgres); over the repositories for one isolate otherwise. */
  consulting?: ConsultingStore;
}

export interface ServiceContext {
  actor: ServiceActor;
  /** Null only for the few actions a signed-in person takes before choosing a workspace. */
  workspace: ServiceWorkspace | null;
  scopes: readonly string[];
  repos: Repos;
  ledger: LedgerStore;
  webhooks: WebhookStore;
  now: () => Date;
  config: ServiceConfig;
  ports: ServicePorts;
  /**
   * The language of the request (docs/i18n.md: `?lang=`, the `gms_lang` cookie, `Accept-Language`),
   * for what is made for the person asking: a PDF's fixed labels, a package email they send. English
   * when absent (jobs, agents). Emails to other people use the recipient's own language instead.
   */
  locale?: Locale;
}

export function makeActor(kind: "user" | "client" | "delegated", userId: string | null, clientId: string | null): ServiceActor {
  const ledger: Actor = kind === "user" ? { kind, userId: userId! } : kind === "client" ? { kind, clientId: clientId! } : { kind, userId: userId!, clientId: clientId! };
  return { kind, userId, clientId, ledger, id: formatActor(ledger) };
}

/** The parts of a ServiceContext that exist without a caller: what jobs and inbound webhooks start from. */
export type BaseContext = Pick<ServiceContext, "repos" | "ledger" | "webhooks" | "now" | "config" | "ports">;

/**
 * A context for work no person asked for: a cron job (`system:<job>`) or a verified Passport event.
 * It carries no scopes, so `authorize` refuses it; only the job and webhook services accept it.
 */
export function systemContext(base: BaseContext, who: { job: string } | "passport", workspace: { id: string; kind: WorkspaceKind } | null): ServiceContext {
  const ledger: Actor = who === "passport" ? { kind: "passport" } : { kind: "system", job: who.job };
  return { ...base, actor: { kind: ledger.kind as "system" | "passport", userId: null, clientId: null, ledger, id: formatActor(ledger) }, workspace: workspace ? { ...workspace, role: null, memberScope: null } : null, scopes: [] };
}

export interface Need {
  /** The scope the action requires. Omit only for person-level actions with no workspace. */
  scope?: Scope;
  /** The workspace kind the action belongs to. */
  kind?: WorkspaceKind;
  /** People only: the role must be one of these. Tokens are bound by `scope`. */
  roles?: readonly string[];
  /** The action must be taken by a signed-in person (never a client-credentials token). */
  person?: boolean;
  /**
   * The workspace that owns the record being touched. It must be the caller's workspace, unless
   * `consent` names an applicant → funder consent that lets the caller's workspace read it, or
   * `share` names one live share of this record. A share does not make the caller a member.
   */
  owner?: string | null;
  consent?: { applicantWorkspaceId: string; funderWorkspaceId: string };
  /** One record a live share may open. Roles are cumulative. Applicant material also needs consent. */
  share?: { objectType: ShareObject; objectId: string; role: ShareRole; applicantWorkspaceId?: string };
  /** What the record is called in the 404 a caller gets for someone else's record. */
  what?: string;
  /**
   * The action is open to a cowriter invited into an outside draft (`isOutsideCowriter`), which
   * then checks the record is that draft. Every other workspace action refuses them.
   */
  cowriter?: boolean;
}

/**
 * The one authorization check. Scope, role, workspace kind and ownership, with cross-workspace
 * reads allowed only through a live row in `consents`. Returns the caller's workspace.
 * A record that belongs to another workspace answers 404, never 403, so ids cannot be probed.
 */
export async function authorize(ctx: ServiceContext, need: Need & { scope: Scope }): Promise<ServiceWorkspace>;
export async function authorize(ctx: ServiceContext, need: Need): Promise<ServiceWorkspace | null>;
export async function authorize(ctx: ServiceContext, need: Need): Promise<ServiceWorkspace | null> {
  if (need.person && !ctx.actor.userId) throw forbidden("person_required", "This action must be taken by a signed-in person");
  const ws = ctx.workspace;
  // A fund advisor's context reads and writes through their funds from here on (services/fund-scope.ts).
  const funds = fundScopeOf(ws);
  if (ws && funds) scopeToFunds(ctx, ws.id, funds);
  if (need.scope) {
    if (!ws) throw forbidden("workspace_required", "Name a workspace for this action");
    if (!ctx.scopes.includes(need.scope)) throw forbidden("insufficient_scope", `This action needs the ${need.scope} scope`, need.scope);
  } else if (!ctx.actor.userId) {
    // No scope names the action, so it is one only a signed-in person takes (onboarding, switching).
    throw forbidden("person_required", "This action must be taken by a signed-in person");
  }
  if (!ws) {
    if (need.kind || need.roles || need.owner !== undefined) throw forbidden("workspace_required", "Name a workspace for this action");
    return null;
  }
  if (need.kind && ws.kind !== need.kind) throw forbidden("wrong_workspace_kind", `This action belongs to ${need.kind} workspaces`);
  const workspaceAction = need.scope !== undefined || need.kind !== undefined || need.roles !== undefined || need.owner !== undefined;
  if (workspaceAction && !need.cowriter && isOutsideCowriter(ws)) throw forbidden("cowriter_draft_only", "You were invited to write the answers of one application. Ask the team for anything else");
  if (need.roles && ws.role !== null && !need.roles.includes(ws.role)) throw forbidden("insufficient_role", `This needs one of these roles: ${need.roles.join(", ")}`);
  if (need.owner !== undefined && need.owner !== ws.id) {
    const covered = need.owner && need.share ? await shareAllows(ctx, ws.id, need.owner, need.share) : false;
    if (!covered) {
      const c = need.consent;
      const party = c && (c.applicantWorkspaceId === ws.id || c.funderWorkspaceId === ws.id);
      const live = party ? await ctx.repos.table("consents").one({ applicant_workspace_id: c.applicantWorkspaceId, funder_workspace_id: c.funderWorkspaceId, revoked_at: null }) : null;
      if (!live) throw notFound(need.what ?? "Resource");
    }
  }
  return ws;
}

export const SHARE_ROLES = ["viewer", "commenter", "reviewer", "editor"] as const;
export type ShareRole = (typeof SHARE_ROLES)[number];
export const SHARE_OBJECTS = ["program", "competition", "application", "award", "submission", "docket", "answer", "document"] as const;
export type ShareObject = (typeof SHARE_OBJECTS)[number];
const SHARE_RANK: Record<ShareRole, number> = { viewer: 1, commenter: 2, reviewer: 3, editor: 4 };

/**
 * A live share from `ownerWorkspaceId` to `callerWorkspaceId` covers this one record at this role
 * or a higher one. Applicant material (an application, a submission, or a competition share used
 * to reach one applicant) also needs a live `funder_share` consent naming that applicant and the
 * receiving workspace. Expired and revoked shares grant nothing.
 */
export async function shareAllows(
  ctx: ServiceContext,
  callerWorkspaceId: string,
  ownerWorkspaceId: string,
  target: { objectType: ShareObject; objectId: string; role: ShareRole; applicantWorkspaceId?: string },
): Promise<boolean> {
  const rows = await ctx.repos.table("shares").find({
    owner_workspace_id: ownerWorkspaceId,
    grantee_workspace_id: callerWorkspaceId,
    object_type: target.objectType,
    object_id: target.objectId,
  });
  const now = ctx.now().toISOString();
  const live = rows.filter((r) => !r.revoked_at && (!r.expires_at || r.expires_at > now) && (SHARE_RANK[r.role as ShareRole] ?? 0) >= SHARE_RANK[target.role]);
  if (!live.length) return false;
  // A share the applicant owns is the grant. Consent is required when the owner is a funder.
  const owner = await ctx.repos.table("workspaces").one({ id: ownerWorkspaceId });
  if (owner?.kind === "applicant") return true;
  const needsConsent = target.objectType === "application" || target.objectType === "submission" || !!target.applicantWorkspaceId;
  if (!needsConsent) return true;
  let applicant = target.applicantWorkspaceId ?? null;
  if (!applicant && target.objectType === "application") applicant = (await ctx.repos.table("applications").one({ id: target.objectId }))?.applicant_workspace_id ?? null;
  if (!applicant && target.objectType === "submission") {
    const submission = await ctx.repos.table("submissions").one({ id: target.objectId });
    const award = submission?.award_id ? await ctx.repos.table("awards").one({ id: submission.award_id }) : null;
    applicant = award?.recipient_workspace_id ?? null;
  }
  if (!applicant) return false;
  const consent = await ctx.repos.table("consents").one({ applicant_workspace_id: applicant, funder_workspace_id: callerWorkspaceId, basis: "funder_share", revoked_at: null });
  return !!consent;
}

/**
 * A human gate that holds on every surface (CLAUDE.md: gated tools cannot be bypassed by any client).
 * Over MCP an agent's gated call becomes an approval request and later runs as the person who
 * approved it; the same action called directly over REST with an agent or API-client token is
 * refused here, unless the token carries the explicit `approvals:bypass` grant.
 */
export function requireApproval(ctx: ServiceContext, what: string): void {
  if (ctx.actor.kind === "user" || ctx.actor.kind === "system") return;
  if (ctx.scopes.includes("approvals:bypass")) return;
  throw forbidden("approval_required", `${what} needs a person's approval. Call the MCP tool, which files the approval request, or do it in the GMS`);
}

/** Append one ledger event for the caller's workspace (or `workspaceId` when it is being created). */
export async function audit(ctx: ServiceContext, eventType: string, subjectType: string, subjectId: string, data: Record<string, unknown> = {}, workspaceId?: string): Promise<void> {
  await record(ctx.ledger, { workspaceId: workspaceId ?? ctx.workspace?.id ?? null, actor: ctx.actor.ledger, eventType, subjectType, subjectId, data }, { now: ctx.now });
}

/** Fan an event out to the workspace's webhook subscriptions. Unknown event types are not sent. */
export async function emit(ctx: ServiceContext, type: string, data: Record<string, unknown>): Promise<void> {
  if (!ctx.workspace || !isWebhookEventType(type)) return;
  await fanOut({ id: crypto.randomUUID(), type, workspaceId: ctx.workspace.id, occurredAt: ctx.now().toISOString(), data }, { store: ctx.webhooks, now: ctx.now });
}

export interface StatusChange {
  /** Ledger event, e.g. `opportunity.published`. */
  event: string;
  subjectType: string;
  subjectId: string;
  current: string;
  from: readonly string[];
  to: string;
  /** Human-readable refusal, or null. Checked after `from`. */
  guard?: () => string | null | Promise<string | null>;
  write: () => Promise<void>;
  /** Webhook event type, when subscribers hear about this change. */
  webhook?: string;
  data?: Record<string, unknown>;
}

/**
 * guard → write → ledger → webhook for records that have no machine in `@gms/workflow`
 * (opportunities, competitions). Applications, awards, agreements, tranches and requirements use
 * their machines through `workflowPorts`.
 */
export async function changeStatus(ctx: ServiceContext, c: StatusChange): Promise<void> {
  if (!c.from.includes(c.current)) throw new ApiError(409, "invalid_transition", `This ${c.subjectType} is ${c.current.replace(/_/g, " ")}; it must be ${c.from.join(" or ")}`);
  const refusal = (await c.guard?.()) ?? null;
  if (refusal) throw new ApiError(409, "guard_failed", refusal);
  await c.write();
  const data = { from: c.current, to: c.to, ...(c.data ?? {}) };
  await audit(ctx, c.event, c.subjectType, c.subjectId, data);
  if (c.webhook) await emit(ctx, c.webhook, { subjectType: c.subjectType, subjectId: c.subjectId, ...data });
}

/** Ports for a `@gms/workflow` machine: the caller supplies the write, ledger and webhooks are wired here. */
export function workflowPorts(ctx: ServiceContext, write: (change: { subjectType: string; subjectId: string; from: string; to: string; patch: Record<string, unknown> }) => Promise<void>) {
  return {
    write,
    ledger: (e: { eventType: string; subjectType: string; subjectId: string; data: Record<string, unknown> }) => audit(ctx, e.eventType, e.subjectType, e.subjectId, e.data),
    emit: (e: { type: string; subjectType: string; subjectId: string; data: Record<string, unknown> }) => emit(ctx, e.type, { subjectType: e.subjectType, subjectId: e.subjectId, ...e.data }),
  };
}

/** Turn a refused database write into the CommonGrants error it should be. */
export async function guardWrite<T>(what: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (!(e instanceof RepoError)) throw e;
    if (e.kind === "conflict") throw new ApiError(409, "conflict", `${what} already exists`);
    if (e.kind === "invalid") throw new ApiError(422, "invalid", `${what} is not valid`);
    throw new ApiError(503, "database_unavailable", "The database could not be reached");
  }
}

export const required = <T>(value: T | null | undefined, what: string): T => {
  if (value === null || value === undefined) throw notFound(what);
  return value;
};

/**
 * Writing imported rows is a signed-in person's act, on every import route: the import wizard's
 * commit and the two older direct CSV imports (`POST /gms/imports/csv`,
 * `POST /gms/outside-applications/import`). Agents and API clients get the same 403 `human_only`,
 * whatever their scopes.
 */
export function importsArePeoples(ctx: Pick<ServiceContext, "actor">): void {
  if (ctx.actor.kind !== "user") throw forbidden("human_only", "A person imports these rows, in the GMS. An agent or API client can read the check but not import it");
}
