// SPDX-License-Identifier: AGPL-3.0-only
// Invitations to apply (docs/access.md). A private call, and any call set to "invited", is open
// only to an organization that accepted one of these. The token is emailed and stored as its
// SHA-256, the same rule as a direct-award invitation. Send limits use the same windows.
import { serverTranslator } from "@gms/i18n/server";
import { cleanLine, containsLink, emailDocument } from "@gms/notify";
import { z } from "zod";
import { randomToken, sha256b64url } from "../auth/crypto.ts";
import { forbidden } from "../auth/verify.ts";
import { ApiError, notFound } from "../lib/errors.ts";
import type { RpcLike } from "../lib/rate-limit.ts";
import { apiId } from "../lib/ids.ts";
import { maskEmail } from "./award-invitations.ts";
import { audit, authorize, requireApproval, type ServiceContext } from "./context.ts";
import { readSendClaim, type InvitationLimiter, type SendKey, type SendLimitName, type SendLimits } from "./direct-award-store.ts";
import { FUNDER_VERIFIED_LEVELS } from "./direct-awards.ts";
import { addressLocale } from "./recipient-locale.ts";
import { verificationOf } from "./profile.ts";
import type { Row } from "./repos/types.ts";

export const COMPETITION_INVITE_TTL_DAYS = 14;
export const COMPETITION_INVITES_PER_DAY = 25;
export const COMPETITION_INVITES_PER_DAY_UNVERIFIED = 10;
export const COMPETITION_INVITES_PER_SENDER_PER_DAY = 25;
export const COMPETITION_INVITES_PER_ADDRESS_PER_DAY = 50;
export const COMPETITION_INVITES_PER_RECIPIENT_PER_WEEK = 3;
export const COMPETITION_INVITES_PER_INSTANCE_PER_DAY = 500;
/** A funder may resend once. A third send is a new invitation after revoke. */
export const COMPETITION_INVITE_MAX_SENDS = 2;
export const INVITATION_TOKEN_PREFIX = "gms_cvi_";

const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const TOKEN = z.string().regex(/^gms_cvi_[A-Za-z0-9_-]{40,80}$/, "This invitation link is not valid");
const emailInput = z.email().max(320).transform((e) => e.trim().toLowerCase());

export const inviteInput = z
  .object({
    email: emailInput.optional(),
    applicantWorkspaceId: z.uuid().optional(),
    organizationName: z.string().trim().min(1).max(200).optional(),
    message: z.string().max(4000).optional(),
  })
  .strict()
  .refine((v) => Number(!!v.email) + Number(!!v.applicantWorkspaceId) === 1, "Name an email address or an applicant workspace, not both");

export const acceptInput = z.object({ token: TOKEN, workspaceId: z.uuid() }).strict();
export const lookupInput = z.object({ token: TOKEN }).strict();

type Invite = Row<"competition_invitations">;
export type InvitationStatus = "sent" | "accepted" | "revoked" | "expired";

export function invitationStatus(row: Pick<Invite, "status" | "expires_at" | "accepted_at" | "revoked_at">, now: Date): InvitationStatus {
  if (row.revoked_at || row.status === "revoked") return "revoked";
  if (row.accepted_at || row.status === "accepted") return "accepted";
  if (Date.parse(row.expires_at) <= now.getTime()) return "expired";
  return "sent";
}

const limitsFor = (verified: boolean): SendLimits => ({
  workspace: verified ? COMPETITION_INVITES_PER_DAY : COMPETITION_INVITES_PER_DAY_UNVERIFIED,
  sender: COMPETITION_INVITES_PER_SENDER_PER_DAY,
  address: COMPETITION_INVITES_PER_ADDRESS_PER_DAY,
  recipient: COMPETITION_INVITES_PER_RECIPIENT_PER_WEEK,
  instance: COMPETITION_INVITES_PER_INSTANCE_PER_DAY,
});

function overLimit(limit: SendLimitName, limits: SendLimits, verified: boolean): ApiError {
  switch (limit) {
    case "workspace":
      return new ApiError(429, "too_many_invitations", `This workspace has sent ${limits.workspace} competition invitations in the last 24 hours, the most we allow${verified ? "" : " for a funder not verified with OpenGrants Passport"}. Try again later`);
    case "sender":
      return new ApiError(429, "too_many_invitations_from_you", `You have sent ${limits.sender} competition invitations in the last 24 hours, across all your workspaces, the most we allow. Try again later`);
    case "address":
      return new ApiError(429, "too_many_invitations_from_network", "Too many competition invitations were sent from your network in the last 24 hours. Try again later");
    case "recipient":
      return new ApiError(429, "too_many_invitations_to_recipient", `This address has been sent ${limits.recipient} competition invitations in the last 7 days, the most we allow. Try again later`);
    default:
      return new ApiError(429, "invitations_paused", "Competition invitations are paused for now because many were sent in the last 24 hours. Try again later");
  }
}

/** Counts against `competition_invitation_sends` when Postgres is not in front (tests, one isolate). */
class TableInviteLimiter implements InvitationLimiter {
  constructor(private readonly ctx: ServiceContext) {}
  async claim(key: SendKey, limits: SendLimits, now: Date) {
    const t = now.getTime();
    const rows = await this.ctx.repos.table("competition_invitation_sends").find({});
    const day = rows.filter((s) => Date.parse(s.sent_at) > t - DAY_MS);
    const week = rows.filter((s) => Date.parse(s.sent_at) > t - WEEK_MS);
    const n = (list: typeof rows, pick: (s: (typeof rows)[number]) => boolean) => list.filter(pick).length;
    if (n(day, (s) => s.workspace_id === key.workspaceId) >= limits.workspace) return { ok: false as const, limit: "workspace" as const };
    if (n(day, (s) => s.sender_user_id === key.senderId) >= limits.sender) return { ok: false as const, limit: "sender" as const };
    if (key.addressKey && n(day, (s) => s.address_key === key.addressKey) >= limits.address) return { ok: false as const, limit: "address" as const };
    if (n(week, (s) => s.recipient_digest === key.recipientDigest) >= limits.recipient) return { ok: false as const, limit: "recipient" as const };
    if (day.length >= limits.instance) return { ok: false as const, limit: "instance" as const };
    const row = await this.ctx.repos.table("competition_invitation_sends").insert({
      workspace_id: key.workspaceId,
      sender_user_id: key.senderId,
      address_key: key.addressKey,
      recipient_digest: key.recipientDigest,
      sent_at: now.toISOString(),
    });
    return { ok: true as const, sendId: row.id };
  }
  async release(sendId: string) {
    await this.ctx.repos.table("competition_invitation_sends").remove({ id: sendId });
  }
}

/** The database's atomic counter (`gms_claim_competition_invitation_send`, migration 0050). */
export class SupabaseCompetitionInviteLimiter implements InvitationLimiter {
  constructor(private readonly client: RpcLike) {}
  async claim(key: SendKey, limits: SendLimits) {
    const { data, error } = await this.client.rpc("gms_claim_competition_invitation_send", {
      p_workspace: key.workspaceId,
      p_sender: key.senderId,
      p_address: key.addressKey,
      p_recipient: key.recipientDigest,
      p_workspace_limit: limits.workspace,
      p_sender_limit: limits.sender,
      p_address_limit: limits.address,
      p_recipient_limit: limits.recipient,
      p_instance_limit: limits.instance,
    });
    if (error) throw new Error(`Counting competition invitations failed: ${error.message}`);
    return readSendClaim(data);
  }
  async release(sendId: string) {
    const { error } = await this.client.rpc("gms_release_competition_invitation_send", { p_send: sendId });
    if (error) throw new Error(`Releasing a competition invitation count failed: ${error.message}`);
  }
}

const limiterFor = (ctx: ServiceContext): InvitationLimiter => ctx.ports.competitionInvites ?? new TableInviteLimiter(ctx);

const view = (row: Invite, now: Date) => ({
  id: row.id,
  competitionId: apiId("competition", row.competition_id),
  email: row.email ? maskEmail(row.email) : null,
  applicantWorkspaceId: row.applicant_workspace_id,
  organizationName: row.organization_name,
  status: invitationStatus(row, now),
  expiresAt: row.expires_at,
  sentCount: row.sent_count,
  acceptedWorkspaceId: row.accepted_workspace_id,
  createdAt: row.created_at,
});

async function competitionInWorkspace(ctx: ServiceContext, competitionId: string) {
  const ws = await authorize(ctx, { scope: "competitions:read", kind: "funder" });
  const competition = await ctx.repos.table("competitions").one({ id: competitionId, workspace_id: ws.id });
  if (!competition) throw notFound("Competition");
  const opportunity = await ctx.repos.table("opportunities").one({ id: competition.opportunity_id, workspace_id: ws.id });
  if (!opportunity) throw notFound("Competition");
  return { ws, competition, opportunity };
}

export async function listCompetitionInvitations(ctx: ServiceContext, competitionId: string) {
  await competitionInWorkspace(ctx, competitionId);
  const rows = await ctx.repos.table("competition_invitations").find({ competition_id: competitionId }, { orderBy: "created_at", ascending: false });
  return { items: rows.map((r) => view(r, ctx.now())) };
}

async function liveDuplicate(ctx: ServiceContext, competitionId: string, input: z.output<typeof inviteInput>) {
  const rows = await ctx.repos.table("competition_invitations").find({ competition_id: competitionId });
  return rows.find((r) => !r.revoked_at && (input.email ? r.email === input.email : r.applicant_workspace_id === input.applicantWorkspaceId));
}

const messageOf = (raw: string | undefined) => {
  if (!raw?.trim()) return null;
  const cleaned = cleanLine(raw);
  if (containsLink(cleaned)) throw new ApiError(422, "message_has_link", "The note cannot contain a web or email address. The invitation already links to the call.");
  return cleaned.slice(0, 2000);
};

async function sendMail(ctx: ServiceContext, row: Invite, token: string, callTitle: string, funderName: string) {
  if (!row.email || !ctx.ports.mailer || !ctx.config.mailFrom) return false;
  const locale = await addressLocale(ctx, row.email);
  const t = serverTranslator(locale, "email");
  const link = `${ctx.config.webBaseUrl}/invitations/competition?token=${encodeURIComponent(token)}`;
  const values = { funder: funderName, organization: row.organization_name ?? row.email, call: callTitle, link, expires: row.expires_at.slice(0, 10) };
  const subject = t("competitionInvite.subject", values);
  const text = t("competitionInvite.text", values);
  await ctx.ports.mailer.send({
    from: ctx.config.mailFrom,
    to: [row.email],
    subject,
    text,
    html: emailDocument(`<p>${text.replace(/\n/g, "<br>")}</p>`, subject, locale),
    locale,
    idempotencyKey: `competition-invite-${row.id}-${row.sent_count}`,
  });
  return true;
}

/**
 * Staff of the funder that owns this competition, and a person. Called before the body is read, so
 * someone who cannot invite is refused even when the body is not valid.
 */
export async function gateCompetitionInvite(ctx: ServiceContext, competitionId: string) {
  requireApproval(ctx, "Inviting an organization to apply");
  await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: ["admin", "program_officer"] });
  if (!ctx.actor.userId) throw forbidden("person_required", "A signed-in person sends an invitation");
  return competitionInWorkspace(ctx, competitionId);
}

export async function inviteToCompetition(ctx: ServiceContext, competitionId: string, input: z.output<typeof inviteInput>, origin: { address: string | null } = { address: null }) {
  const { ws, competition, opportunity } = await gateCompetitionInvite(ctx, competitionId);
  const senderId = ctx.actor.userId;
  if (!senderId) throw forbidden("person_required", "A signed-in person sends an invitation");
  if (input.applicantWorkspaceId) {
    const applicant = await ctx.repos.table("workspaces").one({ id: input.applicantWorkspaceId, kind: "applicant" });
    if (!applicant) throw new ApiError(422, "unknown_applicant", "That workspace is not an applicant workspace.");
  }
  if (await liveDuplicate(ctx, competition.id, input)) throw new ApiError(409, "invitation_exists", "That organization already has an invitation to this competition.");
  const funder = await ctx.repos.table("workspaces").one({ id: ws.id });
  const level = verificationOf(funder!).level;
  const verified = level !== null && (FUNDER_VERIFIED_LEVELS as readonly string[]).includes(level);
  const recipient = input.email ?? `workspace:${input.applicantWorkspaceId}`;
  const key: SendKey = { workspaceId: ws.id, senderId, addressKey: origin.address, recipientDigest: await sha256b64url(recipient) };
  const limits = limitsFor(verified);
  const counted = await limiterFor(ctx).claim(key, limits, ctx.now());
  if (!counted.ok) throw overLimit(counted.limit, limits, verified);
  const token = randomToken(INVITATION_TOKEN_PREFIX);
  const now = ctx.now();
  let row: Invite;
  try {
    row = await ctx.repos.table("competition_invitations").insert({
      workspace_id: ws.id,
      competition_id: competition.id,
      email: input.email ?? null,
      applicant_workspace_id: input.applicantWorkspaceId ?? null,
      organization_name: input.organizationName ?? null,
      message: messageOf(input.message),
      token_hash: await sha256b64url(token),
      status: "sent",
      expires_at: new Date(now.getTime() + COMPETITION_INVITE_TTL_DAYS * DAY_MS).toISOString(),
      sent_count: 1,
      last_sent_at: now.toISOString(),
      created_by: senderId,
    });
  } catch (e) {
    await limiterFor(ctx).release(counted.sendId, now).catch(() => undefined);
    throw e;
  }
  const emailed = await sendMail(ctx, row, token, opportunity.title, funder?.display_name ?? "A funder").catch(async () => {
    await limiterFor(ctx).release(counted.sendId, now).catch(() => undefined);
    await ctx.repos.table("competition_invitations").remove({ id: row.id });
    throw new ApiError(503, "mail_failed", "The invitation could not be emailed. Nothing was saved. Try again.");
  });
  await audit(ctx, "competition.invitation_sent", "competition", competition.id, { invitationId: row.id, email: row.email ? maskEmail(row.email) : null, applicantWorkspaceId: row.applicant_workspace_id, emailed });
  return { ...view(row, now), emailed };
}

export async function resendCompetitionInvitation(ctx: ServiceContext, invitationId: string, origin: { address: string | null } = { address: null }) {
  requireApproval(ctx, "Resending an invitation to apply");
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: ["admin", "program_officer"] });
  if (!ctx.actor.userId) throw forbidden("person_required", "A signed-in person resends an invitation");
  const row = await ctx.repos.table("competition_invitations").one({ id: invitationId, workspace_id: ws.id });
  if (!row) throw notFound("Invitation");
  const status = invitationStatus(row, ctx.now());
  if (status === "accepted") throw new ApiError(409, "invitation_used", "This invitation was already accepted.");
  if (status === "revoked") throw new ApiError(409, "invitation_revoked", "This invitation was revoked. Send a new one.");
  if (row.sent_count >= COMPETITION_INVITE_MAX_SENDS) throw new ApiError(409, "invitation_resent", "This invitation was already resent once.");
  if (!row.email) throw new ApiError(422, "no_email", "This invitation is for a workspace. It is waiting on that organization's home.");
  const competition = await ctx.repos.table("competitions").one({ id: row.competition_id, workspace_id: ws.id });
  const opportunity = competition ? await ctx.repos.table("opportunities").one({ id: competition.opportunity_id }) : null;
  const funder = await ctx.repos.table("workspaces").one({ id: ws.id });
  const level = verificationOf(funder!).level;
  const verified = level !== null && (FUNDER_VERIFIED_LEVELS as readonly string[]).includes(level);
  const key: SendKey = { workspaceId: ws.id, senderId: ctx.actor.userId, addressKey: origin.address, recipientDigest: await sha256b64url(row.email) };
  const limits = limitsFor(verified);
  const counted = await limiterFor(ctx).claim(key, limits, ctx.now());
  if (!counted.ok) throw overLimit(counted.limit, limits, verified);
  const token = randomToken(INVITATION_TOKEN_PREFIX);
  const now = ctx.now();
  const [updated] = await ctx.repos.table("competition_invitations").update(
    { id: row.id, status: "sent" },
    { token_hash: await sha256b64url(token), expires_at: new Date(now.getTime() + COMPETITION_INVITE_TTL_DAYS * DAY_MS).toISOString(), sent_count: row.sent_count + 1, last_sent_at: now.toISOString(), status: "sent" },
  );
  if (!updated) {
    await limiterFor(ctx).release(counted.sendId, now).catch(() => undefined);
    throw new ApiError(409, "conflict", "This invitation changed. Reload and try again.");
  }
  await sendMail(ctx, updated, token, opportunity?.title ?? "a call", funder?.display_name ?? "A funder").catch(async (e) => {
    await limiterFor(ctx).release(counted.sendId, now).catch(() => undefined);
    throw e;
  });
  await audit(ctx, "competition.invitation_resent", "competition", row.competition_id, { invitationId: row.id, email: maskEmail(row.email), sentCount: updated.sent_count });
  return view(updated, now);
}

export async function revokeCompetitionInvitation(ctx: ServiceContext, invitationId: string) {
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: ["admin", "program_officer"] });
  const row = await ctx.repos.table("competition_invitations").one({ id: invitationId, workspace_id: ws.id });
  if (!row) throw notFound("Invitation");
  if (row.revoked_at) return view(row, ctx.now());
  if (row.accepted_workspace_id) {
    const apps = await ctx.repos.table("applications").find({ competition_id: row.competition_id, applicant_workspace_id: row.accepted_workspace_id });
    const submitted = apps.find((a) => a.status !== "draft" && a.status !== "withdrawn" && a.submitted_at);
    if (submitted) throw new ApiError(409, "invitation_used", "This organization already submitted an application, so the invitation stays. Decline the application if you are not moving ahead.");
  }
  const now = ctx.now().toISOString();
  const [updated] = await ctx.repos.table("competition_invitations").update({ id: row.id }, { status: "revoked", revoked_at: now });
  await audit(ctx, "competition.invitation_revoked", "competition", row.competition_id, { invitationId: row.id });
  return view(updated ?? row, ctx.now());
}

async function byToken(ctx: ServiceContext, token: string) {
  const row = await ctx.repos.table("competition_invitations").one({ token_hash: await sha256b64url(token) });
  if (!row) throw new ApiError(404, "invitation_not_found", "This invitation link is not valid. Ask the funder to send it again.");
  return row;
}

async function adminOf(ctx: ServiceContext, userId: string, workspaceId: string) {
  const member = await ctx.repos.table("workspace_members").one({ workspace_id: workspaceId, user_id: userId, role: "admin" });
  if (!member || (member.expires_at && Date.parse(member.expires_at) <= ctx.now().getTime())) return null;
  const workspace = await ctx.repos.table("workspaces").one({ id: workspaceId, kind: "applicant" });
  return workspace;
}

export async function lookupCompetitionInvitation(ctx: ServiceContext, input: z.output<typeof lookupInput>, signedInEmail: string | null) {
  await authorize(ctx, { person: true });
  const row = await byToken(ctx, input.token);
  const status = invitationStatus(row, ctx.now());
  const competition = await ctx.repos.table("competitions").one({ id: row.competition_id });
  const opportunity = competition ? await ctx.repos.table("opportunities").one({ id: competition.opportunity_id }) : null;
  const funder = await ctx.repos.table("workspaces").one({ id: row.workspace_id });
  const emailMatches = row.email ? (signedInEmail ?? "").trim().toLowerCase() === row.email : true;
  return {
    status,
    funderName: funder?.display_name ?? "",
    funderHandle: funder?.handle ?? "",
    callTitle: opportunity?.title ?? "",
    opportunitySlug: opportunity?.slug ?? "",
    competitionId: competition ? apiId("competition", competition.id) : "",
    organizationName: row.organization_name,
    invitedEmail: row.email ? maskEmail(row.email) : null,
    emailMatches,
    applicantWorkspaceId: row.applicant_workspace_id,
  };
}

export async function acceptCompetitionInvitation(ctx: ServiceContext, input: z.output<typeof acceptInput>, signedInEmail: string | null) {
  await authorize(ctx, { person: true });
  if (!ctx.actor.userId) throw forbidden("person_required", "Sign in to accept an invitation");
  const row = await byToken(ctx, input.token);
  const status = invitationStatus(row, ctx.now());
  if (status === "accepted") throw new ApiError(409, "invitation_used", "This invitation was already accepted.");
  if (status === "revoked") throw new ApiError(410, "invitation_revoked", "The funder revoked this invitation.");
  if (status === "expired") throw new ApiError(410, "invitation_expired", "This invitation has expired. Ask the funder to send it again.");
  if (row.email && (signedInEmail ?? "").trim().toLowerCase() !== row.email) {
    throw forbidden("email_mismatch", `Sign in with the address the invitation was sent to: ${maskEmail(row.email)}`);
  }
  const workspaceId = row.applicant_workspace_id ?? input.workspaceId;
  if (row.applicant_workspace_id && row.applicant_workspace_id !== input.workspaceId) {
    throw forbidden("wrong_workspace", "Accept this invitation in the workspace it was sent to.");
  }
  const workspace = await adminOf(ctx, ctx.actor.userId, workspaceId);
  if (!workspace) throw forbidden("not_workspace_admin", "You can accept only for an organization workspace where you are an admin.");
  const now = ctx.now().toISOString();
  const [updated] = await ctx.repos.table("competition_invitations").update(
    { id: row.id, status: "sent" },
    { status: "accepted", accepted_at: now, accepted_by: ctx.actor.userId, accepted_workspace_id: workspace.id },
  );
  if (!updated) throw new ApiError(409, "conflict", "This invitation changed. Reload and try again.");
  await audit(ctx, "competition.invitation_accepted", "competition", row.competition_id, { invitationId: row.id, applicantWorkspaceId: workspace.id }, row.workspace_id);
  return view(updated, ctx.now());
}

/** Invitations this signed-in person can act on, for the applicant home. Hidden by the screen when empty. */
export async function listMyInvitations(ctx: ServiceContext, signedInEmail: string | null) {
  const ws = await authorize(ctx, { scope: "applications:read", kind: "applicant" });
  const email = (signedInEmail ?? "").trim().toLowerCase();
  const [byWorkspace, byAccepted, byEmail] = await Promise.all([
    ctx.repos.table("competition_invitations").find({ applicant_workspace_id: ws.id }),
    ctx.repos.table("competition_invitations").find({ accepted_workspace_id: ws.id }),
    email ? ctx.repos.table("competition_invitations").find({ email }) : Promise.resolve([]),
  ]);
  const rows = [...byWorkspace, ...byAccepted, ...byEmail].filter((r, i, all) => {
    if (r.revoked_at || all.findIndex((x) => x.id === r.id) !== i) return false;
    if (r.accepted_workspace_id === ws.id || r.applicant_workspace_id === ws.id) return true;
    return !!email && r.email === email && !r.accepted_at;
  });
  const out = [];
  for (const row of rows) {
    const competition = await ctx.repos.table("competitions").one({ id: row.competition_id });
    const opportunity = competition ? await ctx.repos.table("opportunities").one({ id: competition.opportunity_id }) : null;
    const funder = await ctx.repos.table("workspaces").one({ id: row.workspace_id });
    if (!competition || !opportunity || !funder) continue;
    out.push({
      ...view(row, ctx.now()),
      callTitle: opportunity.title,
      funderName: funder.display_name,
      funderHandle: funder.handle,
      opportunitySlug: opportunity.slug,
      competitionId: apiId("competition", competition.id),
    });
  }
  return { items: out };
}

/**
 * Workspaces a funder can invite without typing an address: past grantees of this program, and
 * organizations waitlisted on this competition. The funder still sends each invitation.
 */
export async function suggestInvitees(ctx: ServiceContext, competitionId: string) {
  const { competition, opportunity } = await competitionInWorkspace(ctx, competitionId);
  const awards = opportunity.program_id
    ? await ctx.repos.table("awards").find({ workspace_id: competition.workspace_id, program_id: opportunity.program_id })
    : [];
  const grantees = [...new Set(awards.map((a) => a.recipient_workspace_id).filter((id): id is string => !!id))];
  const decisions = await ctx.repos.table("decisions").find({ competition_id: competition.id, outcome: "waitlist" });
  const waitlistedApps = decisions.length ? await ctx.repos.table("applications").find({ id: decisions.map((d) => d.application_id) }) : [];
  const waitlist = [...new Set(waitlistedApps.map((a) => a.applicant_workspace_id))];
  const ids = [...new Set([...grantees, ...waitlist])];
  const workspaces = ids.length ? await ctx.repos.table("workspaces").find({ id: ids }) : [];
  const name = new Map(workspaces.map((w) => [w.id, w.display_name]));
  return {
    pastGrantees: grantees.filter((id) => name.has(id)).map((id) => ({ workspaceId: id, name: name.get(id)! })),
    waitlist: waitlist.filter((id) => name.has(id)).map((id) => ({ workspaceId: id, name: name.get(id)! })),
  };
}
