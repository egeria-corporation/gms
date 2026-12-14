// SPDX-License-Identifier: AGPL-3.0-only
// One funder shares one record with another funder. A share is not membership and never grants a
// status change, a decision, an award, a payment, an invitation, or the right to share it onward.
// Setup, a rubric, and a docket need no consent. An application, its answers, a report, or the
// applicant's documents need a live funder_share consent naming that applicant and the receiving
// workspace. Until then the share grants nothing and the funder sees "Waiting for the applicant".
import { detectCoi } from "@gms/review";
import { z } from "zod";
import { randomToken, sha256b64url } from "../auth/crypto.ts";
import { ApiError, notFound } from "../lib/errors.ts";
import { isUuid } from "@gms/protocol";
import { uuidOf } from "../lib/ids.ts";
import { STAFF_ROLES } from "./awards.ts";
import { audit, authorize, emit, requireApproval, required, shareAllows, SHARE_OBJECTS, SHARE_ROLES, type ServiceContext, type ShareObject, type ShareRole } from "./context.ts";
import { declaredAtSigning } from "./review-privacy.ts";
import type { Row } from "./repos/types.ts";

type Share = Row<"shares">;

const OBJECT = z.enum(SHARE_OBJECTS);
const ROLE = z.enum(SHARE_ROLES);
const NEEDS_CONSENT = new Set<ShareObject>(["application", "submission"]);

const maskEmail = (email: string) => {
  const at = email.lastIndexOf("@");
  return at > 0 ? `${email.slice(0, 1)}…${email.slice(at)}` : "…";
};

/** A raw UUID, or a prefixed id for the kinds that have one. Programs stay raw UUIDs. */
export function shareObjectId(objectType: ShareObject, id: string): string {
  if (isUuid(id)) return id.toLowerCase();
  if (objectType === "program") throw notFound("Program");
  const kind = objectType === "docket" ? "competition" : objectType;
  return uuidOf(kind as "competition", id, "Record");
}

const dead = (share: Share, now: string) => !!share.revoked_at || (!!share.expires_at && share.expires_at <= now);

async function owned(ctx: ServiceContext, workspaceId: string, objectType: ShareObject, objectId: string): Promise<Row<"programs"> | Row<"competitions"> | Row<"applications"> | Row<"awards"> | Row<"submissions"> | Row<"answers"> | Row<"documents"> | null> {
  const table = objectType === "program" ? "programs" : objectType === "award" ? "awards" : objectType === "application" ? "applications" : objectType === "submission" ? "submissions" : objectType === "answer" ? "answers" : objectType === "document" ? "documents" : "competitions";
  return ctx.repos.table(table).one({ id: objectId, workspace_id: workspaceId });
}

async function accessOf(ctx: ServiceContext, share: Share): Promise<"open" | "waiting" | "revoked" | "expired"> {
  const now = ctx.now().toISOString();
  if (share.revoked_at) return "revoked";
  if (share.expires_at && share.expires_at <= now) return "expired";
  if (!share.grantee_workspace_id) return "waiting";
  if (!NEEDS_CONSENT.has(share.object_type as ShareObject)) return "open";
  const ok = await shareAllows(ctx, share.grantee_workspace_id, share.owner_workspace_id, { objectType: share.object_type as ShareObject, objectId: share.object_id, role: "viewer" });
  return ok ? "open" : "waiting";
}

async function otherName(ctx: ServiceContext, share: Share): Promise<string> {
  if (share.grantee_workspace_id) {
    const ws = await ctx.repos.table("workspaces").one({ id: share.grantee_workspace_id });
    return ws?.display_name ?? "Another funder";
  }
  return share.grantee_email ? maskEmail(share.grantee_email) : "Pending";
}

async function view(ctx: ServiceContext, share: Share, direction: "by_us" | "with_us") {
  const row = await owned(ctx, share.owner_workspace_id, share.object_type as ShareObject, share.object_id);
  const label = row && "title" in row && typeof row.title === "string" ? row.title : row && "name" in row && typeof row.name === "string" ? row.name : "Shared record";
  const other = direction === "by_us" ? await otherName(ctx, share) : (await ctx.repos.table("workspaces").one({ id: share.owner_workspace_id }))?.display_name ?? "A funder";
  return {
    id: share.id,
    direction,
    objectType: share.object_type,
    objectId: share.object_id,
    objectLabel: label,
    otherName: other,
    role: share.role,
    access: await accessOf(ctx, share),
    asked: false,
    review: null,
    expiresAt: share.expires_at,
    revokedAt: share.revoked_at,
  };
}

export async function listShares(ctx: ServiceContext) {
  const ws = await authorize(ctx, { scope: "competitions:read", kind: "funder" });
  const ownedRows = await ctx.repos.table("shares").find({ owner_workspace_id: ws.id }, { orderBy: "created_at", ascending: false, limit: 200 });
  const incoming = await ctx.repos.table("shares").find({ grantee_workspace_id: ws.id }, { orderBy: "created_at", ascending: false, limit: 200 });
  const shares = [];
  for (const row of ownedRows) shares.push(await view(ctx, row, "by_us"));
  for (const row of incoming) shares.push(await view(ctx, row, "with_us"));
  return { shares };
}

export const createShareInput = z
  .object({
    objectType: OBJECT,
    objectId: z.string().min(8).max(80),
    role: ROLE,
    granteeWorkspaceId: z.uuid().optional(),
    granteeEmail: z.email().max(320).optional(),
    expiresAt: z.iso.datetime({ offset: true }).optional(),
  })
  .strict();

/** Share one record. A person does this; an agent waits for approval. Reviewer is competition-only. */
export async function createShare(ctx: ServiceContext, input: z.output<typeof createShareInput>) {
  requireApproval(ctx, "Sharing a record");
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: STAFF_ROLES });
  const objectType = input.objectType;
  const objectId = shareObjectId(objectType, input.objectId);
  if (input.role === "reviewer" && objectType !== "competition") throw new ApiError(422, "reviewer_competition_only", "The reviewer role is only for a competition");
  const parties = [input.granteeWorkspaceId, input.granteeEmail].filter((v) => v !== undefined);
  if (parties.length !== 1) throw new ApiError(422, "share_needs_one_party", "Name the workspace to share with, or an email address, and only one of those");
  if (input.granteeWorkspaceId === ws.id) throw new ApiError(422, "share_needs_one_party", "Share with another workspace");
  if (!(await owned(ctx, ws.id, objectType, objectId))) throw notFound("Record");
  if (input.granteeWorkspaceId && !(await ctx.repos.table("workspaces").one({ id: input.granteeWorkspaceId, kind: "funder" }))) throw notFound("Workspace");
  let token: string | null = null;
  let tokenHash: string | null = null;
  const email = input.granteeEmail?.trim().toLowerCase() ?? null;
  if (email) {
    token = randomToken("gms_shr_");
    tokenHash = await sha256b64url(token);
  }
  const row = await ctx.repos.table("shares").insert({
    owner_workspace_id: ws.id,
    object_type: objectType,
    object_id: objectId,
    grantee_workspace_id: input.granteeWorkspaceId ?? null,
    grantee_email: email,
    role: input.role,
    expires_at: input.expiresAt ?? null,
    token_hash: tokenHash,
    created_by: ctx.actor.userId,
  });
  await audit(ctx, "share.created", objectType, objectId, { shareId: row.id, role: input.role, granteeWorkspaceId: input.granteeWorkspaceId ?? null, email: email ? maskEmail(email) : null });
  await emit(ctx, "share.created", { shareId: row.id, objectType, objectId, role: input.role });
  return { ...(await view(ctx, row, "by_us")), ...(token ? { token } : {}) };
}

async function partyShare(ctx: ServiceContext, shareId: string) {
  const ws = await authorize(ctx, { scope: "competitions:read", kind: "funder" });
  const share = required(await ctx.repos.table("shares").one({ id: shareId }), "Share");
  if (share.owner_workspace_id !== ws.id && share.grantee_workspace_id !== ws.id) throw notFound("Share");
  return { ws, share };
}

export async function readShare(ctx: ServiceContext, shareId: string) {
  const { ws, share } = await partyShare(ctx, shareId);
  const direction = share.owner_workspace_id === ws.id ? "by_us" : "with_us";
  const access = await accessOf(ctx, share);
  const base = await view(ctx, share, direction);
  if (direction === "by_us" || access !== "open") return { ...base, record: null };
  return { ...base, record: await recordForGrantee(ctx, share) };
}

async function recordForGrantee(ctx: ServiceContext, share: Share) {
  const type = share.object_type as ShareObject;
  if (type === "application") {
    const app = required(await ctx.repos.table("applications").one({ id: share.object_id, workspace_id: share.owner_workspace_id }), "Application");
    const responses = await ctx.repos.table("form_responses").find({ application_id: app.id });
    return { kind: "application" as const, title: app.title, status: app.status, answers: responses.map((r) => ({ formId: r.form_id, response: r.response })) };
  }
  if (type === "competition" || type === "docket") {
    const competition = required(await ctx.repos.table("competitions").one({ id: share.object_id, workspace_id: share.owner_workspace_id }), "Competition");
    if (type === "competition") return { kind: "competition" as const, title: competition.title, status: competition.status };
    const applications = await ctx.repos.table("applications").find({ competition_id: competition.id, workspace_id: share.owner_workspace_id });
    return { kind: "docket" as const, title: competition.title, applications: applications.map((a) => ({ id: a.id, title: a.title, status: a.status })) };
  }
  if (type === "award") {
    const award = required(await ctx.repos.table("awards").one({ id: share.object_id, workspace_id: share.owner_workspace_id }), "Award");
    return { kind: "award" as const, title: award.title, status: award.status };
  }
  if (type === "program") {
    const program = required(await ctx.repos.table("programs").one({ id: share.object_id, workspace_id: share.owner_workspace_id }), "Program");
    return { kind: "program" as const, title: program.name };
  }
  const submission = required(await ctx.repos.table("submissions").one({ id: share.object_id, workspace_id: share.owner_workspace_id }), "Submission");
  return { kind: "submission" as const, id: submission.id, status: submission.status };
}

export async function revokeShare(ctx: ServiceContext, shareId: string) {
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: STAFF_ROLES });
  const share = required(await ctx.repos.table("shares").one({ id: shareId, owner_workspace_id: ws.id }), "Share");
  if (share.revoked_at) return view(ctx, share, "by_us");
  const [row] = await ctx.repos.table("shares").update({ id: share.id, revoked_at: null }, { revoked_at: ctx.now().toISOString() });
  const next = row ?? share;
  await audit(ctx, "share.revoked", share.object_type, share.object_id, { shareId: share.id });
  await emit(ctx, "share.revoked", { shareId: share.id });
  return view(ctx, next, "by_us");
}

/** The receiving funder ends the share. Same effect as revoke: it grants nothing after this. */
export async function leaveShare(ctx: ServiceContext, shareId: string) {
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder" });
  const share = required(await ctx.repos.table("shares").one({ id: shareId, grantee_workspace_id: ws.id }), "Share");
  if (share.revoked_at) return view(ctx, share, "with_us");
  const [row] = await ctx.repos.table("shares").update({ id: share.id, revoked_at: null }, { revoked_at: ctx.now().toISOString() });
  await audit(ctx, "share.left", share.object_type, share.object_id, { shareId: share.id, by: ws.id });
  await emit(ctx, "share.revoked", { shareId: share.id, left: true });
  return view(ctx, row ?? share, "with_us");
}

export async function requestApplicantConsent(ctx: ServiceContext, shareId: string) {
  requireApproval(ctx, "Asking an applicant to share");
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: STAFF_ROLES });
  const share = required(await ctx.repos.table("shares").one({ id: shareId, owner_workspace_id: ws.id }), "Share");
  if (dead(share, ctx.now().toISOString())) throw notFound("Share");
  await audit(ctx, "share.consent_requested", share.object_type, share.object_id, { shareId: share.id });
  await emit(ctx, "share.consent_requested", { shareId: share.id });
  return { ...(await view(ctx, share, "by_us")), asked: true };
}

/** The applicant lets the receiving funder see the material this share names. Revoking the consent later removes that access. */
export async function grantShareConsent(ctx: ServiceContext, shareId: string) {
  const ws = await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin", "editor"] });
  const share = required(await ctx.repos.table("shares").one({ id: shareId }), "Share");
  if (dead(share, ctx.now().toISOString()) || !share.grantee_workspace_id) throw notFound("Share");
  const applicantIds = await applicantIdsFor(ctx, share);
  if (!applicantIds.includes(ws.id)) throw notFound("Share");
  let consent = await ctx.repos.table("consents").one({ applicant_workspace_id: ws.id, funder_workspace_id: share.grantee_workspace_id, basis: "funder_share", revoked_at: null });
  if (!consent) {
    consent = await ctx.repos.table("consents").insert({
      applicant_workspace_id: ws.id,
      funder_workspace_id: share.grantee_workspace_id,
      basis: "funder_share",
      scopes: ["application:read"],
      granted_by: ctx.actor.userId,
      granted_at: ctx.now().toISOString(),
    });
  }
  if (share.object_type === "application" || share.object_type === "submission") {
    await ctx.repos.table("shares").update({ id: share.id }, { consent_id: consent.id });
  }
  await audit(ctx, "share.consent_granted", share.object_type, share.object_id, { shareId: share.id, consentId: consent.id }, ws.id);
  await emit(ctx, "share.consent_granted", { shareId: share.id, consentId: consent.id });
  return { consentId: consent.id, access: "open" as const };
}

async function applicantIdsFor(ctx: ServiceContext, share: Share): Promise<string[]> {
  if (share.object_type === "application") {
    const app = await ctx.repos.table("applications").one({ id: share.object_id, workspace_id: share.owner_workspace_id });
    return app ? [app.applicant_workspace_id] : [];
  }
  if (share.object_type === "submission") {
    const submission = await ctx.repos.table("submissions").one({ id: share.object_id });
    const award = submission?.award_id ? await ctx.repos.table("awards").one({ id: submission.award_id }) : null;
    return award?.recipient_workspace_id ? [award.recipient_workspace_id] : [];
  }
  if (share.object_type === "competition" || share.object_type === "docket") {
    const apps = await ctx.repos.table("applications").find({ competition_id: share.object_id, workspace_id: share.owner_workspace_id });
    return [...new Set(apps.map((a) => a.applicant_workspace_id))];
  }
  return [];
}

export const referInput = z.object({ applicationId: z.string().min(8).max(80), granteeWorkspaceId: z.uuid() }).strict();

/** The receiving funder sees nothing of the application until the applicant grants consent. */
export async function referApplication(ctx: ServiceContext, input: z.output<typeof referInput>) {
  requireApproval(ctx, "Referring an application");
  const created = await createShare(ctx, { objectType: "application", objectId: input.applicationId, role: "viewer", granteeWorkspaceId: input.granteeWorkspaceId });
  await emit(ctx, "application.referred", { shareId: created.id, applicationId: input.applicationId, granteeWorkspaceId: input.granteeWorkspaceId });
  return created;
}

export const acceptShareInput = z.object({ token: z.string().min(20).max(200), workspaceId: z.uuid() }).strict();

/** Sign in with the invited address, pick a funder workspace where you are an admin, and the share binds to it. */
export async function acceptEmailShare(ctx: ServiceContext, input: z.output<typeof acceptShareInput>) {
  const userId = ctx.actor.userId;
  if (!userId) throw new ApiError(403, "person_required", "Sign in with the invited address to accept this share");
  const hash = await sha256b64url(input.token);
  const share = required(await ctx.repos.table("shares").one({ token_hash: hash }), "Share");
  if (dead(share, ctx.now().toISOString()) || !share.grantee_email) throw notFound("Share");
  const people = await ctx.ports.directory?.lookup([userId]);
  const email = people?.get(userId)?.email?.trim().toLowerCase() ?? null;
  if (!email || email !== share.grantee_email) throw new ApiError(403, "email_mismatch", "Sign in with the address this share was sent to");
  const member = await ctx.repos.table("workspace_members").one({ workspace_id: input.workspaceId, user_id: userId });
  const workspace = await ctx.repos.table("workspaces").one({ id: input.workspaceId, kind: "funder" });
  if (!workspace || member?.role !== "admin") throw new ApiError(403, "insufficient_role", "Accept for a funder workspace where you are an admin");
  const [row] = await ctx.repos.table("shares").update({ id: share.id, token_hash: hash }, { grantee_workspace_id: workspace.id, grantee_email: null, token_hash: null });
  await audit(ctx, "share.bound", share.object_type, share.object_id, { shareId: share.id, email: maskEmail(share.grantee_email) }, workspace.id);
  return view(ctx, row ?? share, "with_us");
}

export const assignBorrowedInput = z.object({ userId: z.uuid(), stage: z.string().min(1).max(60).optional() }).strict();

/**
 * Assign a person from the receiving funder to one submitted application. They are not a member
 * here. They can score only that assignment, and only after the applicant has consented. The
 * owner's conflict check and the stage rubric still apply.
 */
export async function assignBorrowedReviewer(ctx: ServiceContext, shareId: string, input: z.output<typeof assignBorrowedInput>) {
  const ws = await authorize(ctx, { scope: "reviews:write", kind: "funder", roles: STAFF_ROLES });
  const share = required(await ctx.repos.table("shares").one({ id: shareId, owner_workspace_id: ws.id, object_type: "competition", role: "reviewer" }), "Share");
  if (dead(share, ctx.now().toISOString()) || !share.grantee_workspace_id) throw notFound("Share");
  const member = await ctx.repos.table("workspace_members").one({ workspace_id: share.grantee_workspace_id, user_id: input.userId });
  if (!member || !["admin", "program_officer", "reviewer"].includes(member.role)) throw new ApiError(422, "not_a_reviewer", "That person is not a reviewer in the funder you shared this competition with");
  const competition = required(await ctx.repos.table("competitions").one({ id: share.object_id, workspace_id: ws.id }), "Competition");
  const apps = (await ctx.repos.table("applications").find({ competition_id: competition.id, workspace_id: ws.id })).filter((a) => a.submitted_at);
  if (!apps.length) throw new ApiError(409, "invalid_status", "There is no submitted application to assign");
  const app = apps[0]!;
  const stageKey = input.stage ?? app.stage;
  const stages = Array.isArray(competition.stages) ? (competition.stages as { key?: string; rubricId?: string }[]) : [];
  const stage = stages.find((s) => s.key === stageKey);
  if (!stage?.rubricId) throw new ApiError(409, "no_rubric", "Choose a rubric for this stage before assigning a reviewer");
  const rubric = (await ctx.repos.table("rubrics").find({ id: stage.rubricId }, { orderBy: "version", ascending: false, limit: 1 }))[0];
  if (!rubric) throw notFound("Rubric");
  if (await ctx.repos.table("review_assignments").one({ application_id: app.id, stage: stageKey, reviewer_user_id: input.userId })) throw new ApiError(409, "conflict", "That reviewer is already assigned to this application for this stage");
  const applicant = await ctx.repos.table("workspaces").one({ id: app.applicant_workspace_id });
  const people = await ctx.ports.directory?.lookup([input.userId]);
  const email = people?.get(input.userId)?.email ?? "reviewer@example.com";
  const declared = await declaredAtSigning(ctx, ws.id, input.userId);
  const opp = await ctx.repos.table("opportunities").one({ id: app.opportunity_id });
  const coi = detectCoi({ id: input.userId, email, capacity: 1, conflicts: { orgIds: declared.orgIds } }, { id: app.id, applicantOrgId: applicant?.passport_org_id ?? null, programId: opp?.program_id ?? null });
  if (coi) throw new ApiError(409, "conflict_of_interest", coi.detail);
  const row = await ctx.repos.table("review_assignments").insert({
    workspace_id: ws.id,
    application_id: app.id,
    stage: stageKey,
    reviewer_user_id: input.userId,
    rubric_id: rubric.id,
    rubric_version: rubric.version,
    status: "assigned",
    coi: {},
  });
  await audit(ctx, "review.assigned", "application", app.id, { assignmentId: row.id, stage: stageKey, reviewerUserId: input.userId, shareId: share.id });
  return { assignmentId: row.id, applicationId: app.id, stage: stageKey };
}

export const commentInput = z.object({ body: z.string().trim().min(1).max(10_000) }).strict();

/** A comment between the two funders. Applicants never see this thread. */
export async function commentOnShare(ctx: ServiceContext, shareId: string, input: z.output<typeof commentInput>) {
  const { share } = await partyShare(ctx, shareId);
  const ws = ctx.workspace!;
  if (share.grantee_workspace_id !== ws.id) throw new ApiError(403, "insufficient_role", "The receiving funder writes this comment");
  if (dead(share, ctx.now().toISOString())) throw notFound("Share");
  const role = share.role as ShareRole;
  if (({ viewer: 1, commenter: 2, reviewer: 3, editor: 4 }[role] ?? 0) < 2) throw new ApiError(403, "insufficient_role", "This share can view the record. Commenting needs a commenter role");
  const allowed = await shareAllows(ctx, ws.id, share.owner_workspace_id, {
    objectType: share.object_type as ShareObject,
    objectId: share.object_id,
    role: "commenter",
    ...(NEEDS_CONSENT.has(share.object_type as ShareObject) ? {} : {}),
  });
  if (!allowed) throw notFound("Share");
  const existing = (await ctx.repos.table("threads").find({ subject_type: share.object_type, subject_id: share.object_id, visibility: "funders" })).find((t) => t.funder_workspace_id === share.owner_workspace_id);
  const thread = existing ?? (await ctx.repos.table("threads").insert({
    workspace_id: share.owner_workspace_id,
    funder_workspace_id: share.owner_workspace_id,
    applicant_workspace_id: null,
    subject_type: share.object_type,
    subject_id: share.object_id,
    visibility: "funders",
    title: "Shared with another funder",
  }));
  await ctx.repos.table("messages").insert({ thread_id: thread.id, author: ctx.actor.id, author_user_id: ctx.actor.userId, body: input.body });
  await audit(ctx, "message.posted", share.object_type, share.object_id, { threadId: thread.id, visibility: "funders", shareId: share.id });
  return { threadId: thread.id };
}

/** Copy forms, the rubric, eligibility rules, and letter templates into the receiving workspace. Applications are not copied. */
export async function copySetup(ctx: ServiceContext, shareId: string) {
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: STAFF_ROLES });
  const share = required(await ctx.repos.table("shares").one({ id: shareId, grantee_workspace_id: ws.id }), "Share");
  if (dead(share, ctx.now().toISOString())) throw notFound("Share");
  if (share.object_type !== "competition" && share.object_type !== "program") throw new ApiError(422, "not_copyable", "Copy a competition or a program. Applications are not copied");
  const allowed = await shareAllows(ctx, ws.id, share.owner_workspace_id, { objectType: share.object_type, objectId: share.object_id, role: "viewer" });
  if (!allowed) throw notFound("Share");
  const before = await ctx.repos.table("applications").count({ workspace_id: ws.id });
  const competitions = share.object_type === "competition"
    ? [required(await ctx.repos.table("competitions").one({ id: share.object_id, workspace_id: share.owner_workspace_id }), "Competition")]
    : await ctx.repos.table("competitions").find({ workspace_id: share.owner_workspace_id });
  const formIds: string[] = [];
  const rubricIds: string[] = [];
  const opportunityIds: string[] = [];
  for (const competition of competitions) {
    const stages = Array.isArray(competition.stages) ? (competition.stages as { rubricId?: string; forms?: Record<string, number> }[]) : [];
    for (const stage of stages) {
      if (stage.rubricId) {
        const rubric = (await ctx.repos.table("rubrics").find({ id: stage.rubricId }, { orderBy: "version", ascending: false, limit: 1 }))[0];
        if (rubric && rubric.workspace_id === share.owner_workspace_id) {
          const copy = await ctx.repos.table("rubrics").insert({ workspace_id: ws.id, name: rubric.name, criteria: rubric.criteria, overall: rubric.overall });
          rubricIds.push(copy.id);
        }
      }
      for (const formId of Object.keys(stage.forms ?? {})) {
        const form = (await ctx.repos.table("forms").find({ id: formId }, { orderBy: "version", ascending: false, limit: 1 }))[0];
        if (form && form.workspace_id === share.owner_workspace_id) {
          const copy = await ctx.repos.table("forms").insert({
            workspace_id: ws.id,
            title: form.title,
            description: form.description,
            instructions: form.instructions,
            json_schema: form.json_schema,
            ui_schema: form.ui_schema,
            purpose: form.purpose,
          });
          formIds.push(copy.id);
        }
      }
    }
    const opportunity = await ctx.repos.table("opportunities").one({ id: competition.opportunity_id });
    if (opportunity && opportunity.workspace_id === share.owner_workspace_id) {
      const slug = `copy-${opportunity.slug}`.replace(/[^a-z0-9-]/g, "").slice(0, 60) || "copy";
      const copy = await ctx.repos.table("opportunities").insert({
        workspace_id: ws.id,
        slug,
        title: `Copy of ${opportunity.title}`.slice(0, 300),
        description: opportunity.description,
        eligibility_rules: opportunity.eligibility_rules,
        status: "forecasted",
      });
      opportunityIds.push(copy.id);
    }
  }
  const templates = await ctx.repos.table("templates").find({ workspace_id: share.owner_workspace_id });
  const templateIds: string[] = [];
  for (const template of templates) {
    const copy = await ctx.repos.table("templates").insert({ workspace_id: ws.id, name: template.name, kind: template.kind, body: template.body });
    templateIds.push(copy.id);
  }
  const after = await ctx.repos.table("applications").count({ workspace_id: ws.id });
  await audit(ctx, "share.setup_copied", share.object_type, share.object_id, { shareId: share.id, forms: formIds.length, rubrics: rubricIds.length, templates: templateIds.length });
  return { formIds, rubricIds, opportunityIds, templateIds, applicationsCopied: after - before };
}

export const linkAwardsInput = z.object({ awardId: z.uuid(), peerAwardId: z.uuid(), peerWorkspaceId: z.uuid() }).strict();

/**
 * Link two awards so each funder can see the other's award title and status. Payments stay in
 * Passport: this writes no schedule, tranche, or destination. Either funder can leave.
 * Needs a decision: the other funder's share is written when the first funder links, and Leave is how they end it.
 */
export async function linkAwards(ctx: ServiceContext, input: z.output<typeof linkAwardsInput>) {
  const ws = await authorize(ctx, { scope: "awards:write", kind: "funder", roles: STAFF_ROLES });
  const mine = required(await ctx.repos.table("awards").one({ id: input.awardId, workspace_id: ws.id }), "Award");
  const peer = required(await ctx.repos.table("awards").one({ id: input.peerAwardId, workspace_id: input.peerWorkspaceId }), "Award");
  if (peer.workspace_id === ws.id) throw new ApiError(422, "share_needs_one_party", "Link an award in another funder's workspace");
  const outgoing = await ctx.repos.table("shares").insert({ owner_workspace_id: ws.id, object_type: "award", object_id: mine.id, grantee_workspace_id: peer.workspace_id, role: "viewer", created_by: ctx.actor.userId });
  const incoming = await ctx.repos.table("shares").insert({ owner_workspace_id: peer.workspace_id, object_type: "award", object_id: peer.id, grantee_workspace_id: ws.id, role: "viewer", created_by: ctx.actor.userId });
  await audit(ctx, "share.awards_linked", "award", mine.id, { shareId: outgoing.id, peerAwardId: peer.id, peerShareId: incoming.id });
  return { shareId: outgoing.id, peerShareId: incoming.id };
}
