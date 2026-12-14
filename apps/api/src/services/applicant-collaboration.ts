// SPDX-License-Identifier: AGPL-3.0-only
// An applicant invites another organization onto one application, names partners, asks a fiscal
// sponsor to approve, and copies a shared answer or document into their own workspace.
// The invitation is a share this workspace owns. It is not membership. A funder does not see
// these collaborators unless the application names them as partners.
import type { Json } from "@gms/db";
import { z } from "zod";
import { ApiError, notFound } from "../lib/errors.ts";
import { apiId } from "../lib/ids.ts";
import { audit, authorize, emit, requireApproval, type ServiceContext } from "./context.ts";
import type { Row } from "./repos/types.ts";

type App = Row<"applications">;
type Partner = Row<"application_partners">;
type Project = Row<"sponsored_projects">;
const RANK = { viewer: 1, commenter: 2, editor: 3 } as const;
type CollabRole = keyof typeof RANK;

const live = (row: { revoked_at: string | null; expires_at: string | null }, now: string) => !row.revoked_at && (!row.expires_at || row.expires_at > now);

/** The role a share from the applicant workspace gives this caller on this application. */
export async function collaboratorRole(ctx: ServiceContext, callerWorkspaceId: string, app: App): Promise<CollabRole | null> {
  const rows = await ctx.repos.table("shares").find({ owner_workspace_id: app.applicant_workspace_id, grantee_workspace_id: callerWorkspaceId, object_type: "application", object_id: app.id });
  const now = ctx.now().toISOString();
  let best: CollabRole | null = null;
  for (const row of rows) {
    if (!live(row, now)) continue;
    const role = row.role as CollabRole;
    if (!(role in RANK)) continue;
    if (!best || RANK[role] > RANK[best]) best = role;
  }
  return best;
}

export async function recordEdit(ctx: ServiceContext, app: App, formId: string, paths: string[], editorWorkspaceId: string): Promise<void> {
  if (ctx.actor.kind !== "user" || !ctx.actor.userId) return;
  for (const path of paths) {
    await ctx.repos.table("application_edits").insert({ application_id: app.id, lead_workspace_id: app.applicant_workspace_id, form_id: formId, path, editor_user_id: ctx.actor.userId, editor_workspace_id: editorWorkspaceId });
  }
}

async function leadApp(ctx: ServiceContext, appId: string): Promise<{ app: App; workspaceId: string }> {
  const ws = await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin", "editor"] });
  const app = await ctx.repos.table("applications").one({ id: appId, applicant_workspace_id: ws.id });
  if (!app) throw notFound("Application");
  return { app, workspaceId: ws.id };
}

export const inviteCollaboratorInput = z.object({ granteeWorkspaceId: z.uuid(), role: z.enum(["editor", "commenter"]) }).strict();

/** Invite another applicant workspace to read, or to edit answers. They cannot submit or withdraw. */
export async function inviteCollaborator(ctx: ServiceContext, appId: string, input: z.output<typeof inviteCollaboratorInput>) {
  requireApproval(ctx, "Inviting a collaborator");
  const { app, workspaceId } = await leadApp(ctx, appId);
  const grantee = await ctx.repos.table("workspaces").one({ id: input.granteeWorkspaceId, kind: "applicant" });
  if (!grantee || grantee.id === workspaceId) throw notFound("Workspace");
  const share = await ctx.repos.table("shares").insert({ owner_workspace_id: workspaceId, object_type: "application", object_id: app.id, grantee_workspace_id: grantee.id, role: input.role, created_by: ctx.actor.userId });
  await audit(ctx, "application.collaborator_invited", "application", app.id, { shareId: share.id, role: input.role, granteeWorkspaceId: grantee.id });
  await emit(ctx, "application.collaborator_invited", { applicationId: app.id, shareId: share.id, role: input.role });
  return { id: share.id, role: input.role, name: grantee.display_name };
}

export const partnerInput = z
  .object({
    partnerWorkspaceId: z.uuid().optional(),
    name: z.string().trim().min(1).max(200).optional(),
    email: z.email().optional(),
    role: z.enum(["co_lead", "partner", "subrecipient"]),
    budgetShareMinor: z.number().int().nonnegative().optional(),
  })
  .strict()
  .refine((v) => (v.partnerWorkspaceId ? !v.name && !v.email : !!v.name && !!v.email), "Name a workspace, or a name and an email");

export async function addPartner(ctx: ServiceContext, appId: string, input: z.output<typeof partnerInput>) {
  requireApproval(ctx, "Naming a partner");
  const { app, workspaceId } = await leadApp(ctx, appId);
  if (input.partnerWorkspaceId) {
    const partner = await ctx.repos.table("workspaces").one({ id: input.partnerWorkspaceId });
    if (!partner || partner.id === workspaceId) throw notFound("Workspace");
  }
  const row = await ctx.repos.table("application_partners").insert({
    application_id: app.id,
    lead_workspace_id: workspaceId,
    partner_workspace_id: input.partnerWorkspaceId ?? null,
    partner_name: input.name ?? null,
    partner_email: input.email ?? null,
    role: input.role,
    budget_share_minor: input.budgetShareMinor ?? null,
    status: "pending",
  });
  await audit(ctx, "application.partner_added", "application", app.id, { partnerId: row.id, role: input.role });
  return partnerView(ctx, row);
}

export const confirmInput = z.object({ accept: z.boolean().default(true) }).strict();

/** The named partner confirms or declines. A person does this. */
export async function confirmPartnership(ctx: ServiceContext, appId: string, partnerId: string, input: z.output<typeof confirmInput>) {
  if (ctx.actor.kind !== "user") throw new ApiError(403, "person_required", "Confirming a partnership is a person's own action");
  const ws = await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin", "editor"] });
  const row = await ctx.repos.table("application_partners").one({ id: partnerId, application_id: appId, partner_workspace_id: ws.id });
  if (!row) throw notFound("Partner");
  if (row.status !== "pending") throw new ApiError(409, "conflict", "This partnership is already answered");
  const [saved] = await ctx.repos.table("application_partners").update({ id: row.id }, { status: input.accept ? "confirmed" : "declined" });
  await audit(ctx, "application.partnership_answered", "application", appId, { partnerId: row.id, status: saved?.status ?? row.status });
  return partnerView(ctx, saved ?? row);
}

export const sponsorInput = z
  .object({ sponsorWorkspaceId: z.uuid(), name: z.string().trim().min(1).max(200), description: z.string().trim().max(4000).default(""), contactEmail: z.email() })
  .strict();

/** Name the fiscal sponsor and invite them to the application. They must approve before submit. */
export async function setFiscalSponsor(ctx: ServiceContext, appId: string, input: z.output<typeof sponsorInput>) {
  requireApproval(ctx, "Naming a fiscal sponsor");
  const { app, workspaceId } = await leadApp(ctx, appId);
  if (await ctx.repos.table("sponsored_projects").one({ application_id: app.id })) throw new ApiError(409, "conflict", "This application already has a fiscal sponsor");
  const sponsor = await ctx.repos.table("workspaces").one({ id: input.sponsorWorkspaceId, kind: "applicant" });
  if (!sponsor || sponsor.id === workspaceId) throw notFound("Workspace");
  const project = await ctx.repos.table("sponsored_projects").insert({
    application_id: app.id,
    lead_workspace_id: workspaceId,
    sponsor_workspace_id: sponsor.id,
    name: input.name,
    description: input.description,
    contact_email: input.contactEmail,
  });
  await ctx.repos.table("shares").insert({ owner_workspace_id: workspaceId, object_type: "application", object_id: app.id, grantee_workspace_id: sponsor.id, role: "editor", created_by: ctx.actor.userId });
  await audit(ctx, "application.sponsor_set", "application", app.id, { sponsorWorkspaceId: sponsor.id, project: project.name });
  return sponsorView(project, sponsor.display_name);
}

/** The sponsor approves. Only a signed-in person in the sponsor workspace can do this. */
export async function approveAsSponsor(ctx: ServiceContext, appId: string) {
  if (ctx.actor.kind !== "user") throw new ApiError(403, "person_required", "Approving as the fiscal sponsor is a person's own action");
  const ws = await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin"] });
  const project = await ctx.repos.table("sponsored_projects").one({ application_id: appId, sponsor_workspace_id: ws.id });
  if (!project) throw notFound("Sponsored project");
  if (!project.approved_at) {
    await ctx.repos.table("sponsored_projects").update({ id: project.id }, { approved_at: ctx.now().toISOString(), approved_by: ctx.actor.userId });
    await audit(ctx, "application.sponsor_approved", "application", appId, { sponsorWorkspaceId: ws.id });
    await emit(ctx, "application.sponsor_approved", { applicationId: appId, sponsorWorkspaceId: ws.id });
  }
  const sponsor = await ctx.repos.table("workspaces").one({ id: ws.id });
  return sponsorView({ ...project, approved_at: project.approved_at ?? ctx.now().toISOString() }, sponsor?.display_name ?? "");
}

/** The sponsor, when this application is a sponsored project. */
export async function sponsoredProject(ctx: ServiceContext, appId: string): Promise<{ approved: boolean; sponsor: Row<"workspaces"> } | null> {
  const project = await ctx.repos.table("sponsored_projects").one({ application_id: appId });
  if (!project) return null;
  const sponsor = await ctx.repos.table("workspaces").one({ id: project.sponsor_workspace_id });
  if (!sponsor) return null;
  return { approved: project.approved_at !== null, sponsor };
}

/** Whether submit may proceed. Undefined when this application has no sponsor. */
export async function sponsorApproved(ctx: ServiceContext, appId: string): Promise<boolean | undefined> {
  const project = await sponsoredProject(ctx, appId);
  if (!project) return undefined;
  return project.approved;
}

/** The award goes to the sponsor once they have approved. Otherwise it stays with the lead. */
export async function awardRecipientId(ctx: ServiceContext, app: Pick<App, "id" | "applicant_workspace_id">): Promise<string> {
  const project = await ctx.repos.table("sponsored_projects").one({ application_id: app.id });
  if (project?.approved_at) return project.sponsor_workspace_id;
  return app.applicant_workspace_id;
}

/** The sponsor's IRS subsection, when this application is a sponsored project. */
export async function sponsorTaxStatus(ctx: ServiceContext, appId: string): Promise<unknown | undefined> {
  const project = await ctx.repos.table("sponsored_projects").one({ application_id: appId });
  if (!project) return undefined;
  const sponsor = await ctx.repos.table("workspaces").one({ id: project.sponsor_workspace_id });
  if (!sponsor) return undefined;
  const profile = sponsor.profile_projection;
  if (!profile || typeof profile !== "object" || Array.isArray(profile)) return undefined;
  const commonApp = (profile as { commonApp?: { irs?: unknown } }).commonApp;
  return commonApp?.irs;
}

/** Tax status from the sponsor, laid over the project's profile. Everything else stays the project's. */
export function blendSponsorTaxStatus(profile: Json | null, irs: unknown): Json {
  const base = profile && typeof profile === "object" && !Array.isArray(profile) ? { ...(profile as Record<string, unknown>) } : {};
  const commonApp = base.commonApp && typeof base.commonApp === "object" && !Array.isArray(base.commonApp) ? { ...(base.commonApp as Record<string, unknown>) } : {};
  commonApp.irs = irs as Json;
  base.commonApp = commonApp;
  return base as Json;
}

export interface ProjectedPartner {
  name: string;
  role: string;
  status: string;
  budgetShareMinor: number | null;
  verified: boolean;
}

/** Partners named on the application. Collaborators who are only shares are not included. */
export async function namedPartners(ctx: ServiceContext, appId: string): Promise<ProjectedPartner[]> {
  const rows = await ctx.repos.table("application_partners").find({ application_id: appId });
  return Promise.all(rows.map((row) => partnerView(ctx, row)));
}

async function partnerView(ctx: ServiceContext, row: Partner): Promise<ProjectedPartner> {
  const ws = row.partner_workspace_id ? await ctx.repos.table("workspaces").one({ id: row.partner_workspace_id }) : null;
  return {
    name: ws?.display_name ?? row.partner_name ?? "",
    role: row.role,
    status: row.status,
    budgetShareMinor: row.budget_share_minor,
    verified: !!ws?.passport_org_id,
  };
}

function sponsorView(project: Project, sponsorName: string) {
  return { projectName: project.name, sponsorName, description: project.description, approved: project.approved_at !== null };
}

/** The coalition page: collaborators for the applicant side, partners and the sponsor for both. */
export async function getCoalition(ctx: ServiceContext, appId: string) {
  const ws = await authorize(ctx, { scope: "applications:read" });
  const app = await ctx.repos.table("applications").one({ id: appId });
  if (!app) throw notFound("Application");
  const lead = app.applicant_workspace_id === ws.id && ws.kind === "applicant";
  if (lead && ws.role === "consultant" && !((ws.memberScope?.applicationIds as string[] | undefined) ?? []).includes(app.id)) throw notFound("Application");
  const role = !lead && ws.kind === "applicant" ? await collaboratorRole(ctx, ws.id, app) : null;
  const funder = app.workspace_id === ws.id && ws.kind === "funder" && !!app.submitted_at;
  if (!lead && !role && !funder) throw notFound("Application");
  const partners = await namedPartners(ctx, app.id);
  const project = await ctx.repos.table("sponsored_projects").one({ application_id: app.id });
  const sponsorWs = project ? await ctx.repos.table("workspaces").one({ id: project.sponsor_workspace_id }) : null;
  const showPeople = lead || !!role;
  const shares = showPeople ? await ctx.repos.table("shares").find({ owner_workspace_id: app.applicant_workspace_id, object_type: "application", object_id: app.id }) : [];
  const now = ctx.now().toISOString();
  const collaborators = [];
  for (const share of shares) {
    if (!live(share, now) || !share.grantee_workspace_id) continue;
    const grantee = await ctx.repos.table("workspaces").one({ id: share.grantee_workspace_id });
    collaborators.push({ id: share.id, name: grantee?.display_name ?? "", role: share.role });
  }
  const edits = showPeople ? await ctx.repos.table("application_edits").find({ application_id: app.id }, { orderBy: "created_at", ascending: false, limit: 1 }) : [];
  const edit = edits[0];
  const editor = edit ? await ctx.repos.table("workspaces").one({ id: edit.editor_workspace_id }) : null;
  return {
    id: apiId("application", app.id),
    collaborators,
    partners,
    sponsor: project ? sponsorView(project, sponsorWs?.display_name ?? "") : null,
    lastEdit: edit ? { path: edit.path, editorName: editor?.display_name ?? "" } : null,
  };
}

export const copyInput = z.object({ shareId: z.uuid() }).strict();

/** Copy a shared answer or document into this workspace. The original stays where it is. */
export async function copySharedRecord(ctx: ServiceContext, input: z.output<typeof copyInput>) {
  const ws = await authorize(ctx, { scope: "library:write", kind: "applicant", roles: ["admin", "editor"] });
  const share = await ctx.repos.table("shares").one({ id: input.shareId, grantee_workspace_id: ws.id });
  const now = ctx.now().toISOString();
  if (!share || !live(share, now)) throw notFound("Share");
  const owner = await ctx.repos.table("workspaces").one({ id: share.owner_workspace_id });
  if (!owner || owner.kind !== "applicant") throw notFound("Share");
  if (share.object_type === "answer") {
    const answer = await ctx.repos.table("answers").one({ id: share.object_id, workspace_id: share.owner_workspace_id });
    if (!answer) throw notFound("Answer");
    const key = `${answer.key}-copy`.slice(0, 60);
    const copy = await ctx.repos.table("answers").insert({ workspace_id: ws.id, key, title: answer.title, body: answer.body, tags: answer.tags });
    await audit(ctx, "answer.copied", "answer", copy.id, { fromShareId: share.id });
    return { kind: "answer" as const, id: copy.id };
  }
  if (share.object_type === "document") {
    const doc = await ctx.repos.table("documents").one({ id: share.object_id, workspace_id: share.owner_workspace_id });
    if (!doc) throw notFound("Document");
    const copy = await ctx.repos.table("documents").insert({ workspace_id: ws.id, owner_workspace_id: ws.id, name: doc.name, mime: doc.mime, path: doc.path, sha256: doc.sha256, size: doc.size, storage: doc.storage });
    await audit(ctx, "document.copied", "document", copy.id, { fromShareId: share.id });
    return { kind: "document" as const, id: copy.id };
  }
  throw new ApiError(422, "library_copy_only", "Copy a shared answer or a shared document into your own library");
}
