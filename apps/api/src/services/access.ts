// SPDX-License-Identifier: AGPL-3.0-only
// Who may see a call, and who may start an application (docs/access.md). One module: public
// routes, protocol reads, discovery, feeds, the sitemap, the embed, digests and apply all ask here.
import { ApiError, notFound } from "../lib/errors.ts";
import { apiId } from "../lib/ids.ts";
import { audit, type ServiceContext } from "./context.ts";
import type { Row } from "./repos/types.ts";

export const VISIBILITIES = ["public", "unlisted", "private"] as const;
export type Visibility = (typeof VISIBILITIES)[number];
export const APPLY_ACCESS = ["open", "invited"] as const;
export type ApplyAccess = (typeof APPLY_ACCESS)[number];
export const APPLICATION_LIMITS = ["none", "per_competition", "per_opportunity", "per_program_per_fiscal_year"] as const;
export type ApplicationLimit = (typeof APPLICATION_LIMITS)[number];

/** public is the most visible. A call may not sit above its program. */
const RANK: Record<Visibility, number> = { private: 0, unlisted: 1, public: 2 };

type Opp = Pick<Row<"opportunities">, "publish"> & { visibility?: string | null; apply_access?: string | null; application_limit?: string | null; program_id?: string | null; id?: string };

const isVisibility = (v: string | null | undefined): v is Visibility => v === "public" || v === "unlisted" || v === "private";

/**
 * How a call is seen. A stored `private` or `unlisted` wins. A public call whose `publish.publicPage`
 * is false is unlisted: that is how an unlisted call was stored before this column, and the two
 * stay in agreement (`publish.publicPage` is true only for public).
 */
export function visibilityOf(o: Opp): Visibility {
  const pageOn = (o.publish as Record<string, unknown> | null)?.publicPage !== false;
  if (o.visibility === "private") return "private";
  if (o.visibility === "unlisted" || !pageOn) return "unlisted";
  return "public";
}

export function applyAccessOf(o: Opp): ApplyAccess {
  return o.apply_access === "invited" ? "invited" : "open";
}

export function applicationLimitOf(o: Opp): ApplicationLimit {
  return (APPLICATION_LIMITS as readonly string[]).includes(o.application_limit ?? "") ? (o.application_limit as ApplicationLimit) : "per_competition";
}

export const moreVisible = (child: Visibility, parent: Visibility) => RANK[child] > RANK[parent];

/** `publish.publicPage` for this release: public is on, unlisted and private are off. Other flags stay. */
export function publishForVisibility(visibility: Visibility, publish: unknown): Record<string, unknown> {
  const current = (publish as Record<string, unknown> | null) ?? {};
  return { ...current, publicPage: visibility === "public" };
}

/** In lists, feeds, the sitemap, the index, the embed's discovery and digests. A link is a different question. */
export function publiclyListed(o: Opp): boolean {
  return visibilityOf(o) === "public";
}

/** The slug page and the CommonGrants id. Private is never here. */
export function readableByLink(o: Opp): boolean {
  return visibilityOf(o) !== "private";
}

export function assertAccessPair(visibility: Visibility, applyAccess: ApplyAccess): void {
  if (visibility === "private" && applyAccess === "open") {
    throw new ApiError(422, "private_needs_invited", "A private call is open only to invited organizations. Set who can apply to Invited.", [{ code: "private_needs_invited", field: "applyAccess" }]);
  }
}

/** The program a call hangs on, when it has one. */
export async function programOf(ctx: Pick<ServiceContext, "repos">, workspaceId: string, programId: string | null | undefined) {
  if (!programId) return null;
  return ctx.repos.table("programs").one({ id: programId, workspace_id: workspaceId });
}

/**
 * A call cannot be more visible than its program. A private call cannot be open to anyone.
 * When the caller does not name a visibility, a private program's call is private and invited.
 */
export async function resolveOpportunityAccess(
  ctx: Pick<ServiceContext, "repos">,
  workspaceId: string,
  programId: string | null | undefined,
  next: { visibility?: Visibility; applyAccess?: ApplyAccess },
  current?: { visibility: Visibility; applyAccess: ApplyAccess },
): Promise<{ visibility: Visibility; applyAccess: ApplyAccess }> {
  const program = await programOf(ctx, workspaceId, programId);
  const ceiling: Visibility = program && isVisibility(program.visibility) ? program.visibility : "public";
  const visibility = next.visibility ?? current?.visibility ?? (ceiling === "public" ? "public" : ceiling);
  let applyAccess = next.applyAccess ?? current?.applyAccess ?? (visibility === "private" ? "invited" : "open");
  if (moreVisible(visibility, ceiling)) {
    throw new ApiError(422, "exceeds_program_visibility", "This call cannot be more visible than its program. Make the program more visible first, or match the program.", [{ code: "exceeds_program_visibility", field: "visibility" }]);
  }
  if (visibility === "private" && applyAccess === "open" && next.applyAccess === undefined) applyAccess = "invited";
  assertAccessPair(visibility, applyAccess);
  return { visibility, applyAccess };
}

/** Live accepted invitation for this applicant workspace on this competition. */
export async function acceptedInvitation(ctx: Pick<ServiceContext, "repos" | "now">, competitionId: string, applicantWorkspaceId: string) {
  const rows = await ctx.repos.table("competition_invitations").find({ competition_id: competitionId, status: "accepted", accepted_workspace_id: applicantWorkspaceId });
  return rows.find((r) => !r.revoked_at) ?? null;
}

/** Staff of the owning workspace may see a private call. A fund-scoped advisor only within their funds. */
export async function staffMaySeePrivate(
  ctx: Pick<ServiceContext, "repos">,
  opp: { workspace_id: string; program_id: string | null },
  viewer: { workspaceId: string; canRead: boolean; fundIds: readonly string[] | null } | null | undefined,
): Promise<boolean> {
  if (!viewer?.canRead || viewer.workspaceId !== opp.workspace_id) return false;
  if (!viewer.fundIds) return true;
  if (!opp.program_id) return false;
  const program = await ctx.repos.table("programs").one({ id: opp.program_id });
  return !!program?.fund_id && viewer.fundIds.includes(program.fund_id);
}

/**
 * Whether this applicant may start (or keep) an application. Private and unknown is 404.
 * Invited, visible, and no invitation is 403 `not_invited`.
 */
export async function assertCanApply(
  ctx: ServiceContext,
  opp: Row<"opportunities">,
  competitionId: string,
  applicantWorkspaceId: string,
): Promise<void> {
  const visibility = visibilityOf(opp);
  const invited = await acceptedInvitation(ctx, competitionId, applicantWorkspaceId);
  if (visibility === "private" && !invited) throw notFound("Competition");
  if (!opp.published_at) throw notFound("Competition");
  if ((visibility === "private" || applyAccessOf(opp) === "invited") && !invited) {
    throw new ApiError(403, "not_invited", "This call is open to invited organizations. Ask the funder for an invitation.");
  }
}

/** Workspaces that count as the same organization: the Passport org when linked, otherwise this workspace. */
async function organizationWorkspaceIds(ctx: ServiceContext, applicantWorkspaceId: string): Promise<string[]> {
  const me = await ctx.repos.table("workspaces").one({ id: applicantWorkspaceId });
  if (!me?.passport_org_id) return [applicantWorkspaceId];
  const same = await ctx.repos.table("workspaces").find({ passport_org_id: me.passport_org_id, kind: "applicant" });
  const ids = same.map((w) => w.id);
  return ids.includes(applicantWorkspaceId) ? ids : [applicantWorkspaceId, ...ids];
}

const live = (status: string) => status !== "withdrawn" && status !== "declined";

/**
 * The application cap. `per_competition` is the caller's existing "return the one you started"
 * check. `none` allows another. The other two answer 409 `application_limit_reached` and name
 * the application already on file.
 */
export async function assertApplicationLimit(ctx: ServiceContext, opp: Row<"opportunities">, competitionId: string, applicantWorkspaceId: string): Promise<void> {
  const limit = applicationLimitOf(opp);
  if (limit === "none" || limit === "per_competition") return;
  const workspaceIds = await organizationWorkspaceIds(ctx, applicantWorkspaceId);
  const apps = (await ctx.repos.table("applications").find({ applicant_workspace_id: workspaceIds })).filter((a) => live(a.status));
  if (limit === "per_opportunity") {
    const prior = apps.find((a) => a.opportunity_id === opp.id && a.competition_id !== competitionId);
    if (prior) throw limitReached(prior.id, "this opportunity");
    return;
  }
  if (!opp.program_id) return;
  const program = await ctx.repos.table("programs").one({ id: opp.program_id });
  const year = program?.fiscal_year ?? ctx.now().getUTCFullYear();
  const opps = await ctx.repos.table("opportunities").find({ program_id: opp.program_id, workspace_id: opp.workspace_id });
  const oppIds = new Set(opps.map((o) => o.id));
  const prior = apps.find((a) => oppIds.has(a.opportunity_id) && a.competition_id !== competitionId && new Date(a.created_at).getUTCFullYear() === year);
  if (prior) throw limitReached(prior.id, "this program this fiscal year");
}

function limitReached(applicationId: string, where: string): ApiError {
  const id = apiId("application", applicationId);
  return new ApiError(409, "application_limit_reached", `This organization already has an application for ${where}.`, [{ code: "application_limit_reached", field: "applicationId", detail: id }]);
}

/** Making a program more private lowers each call that sat above it, and records each one. */
export async function lowerOpportunitiesTo(ctx: ServiceContext, program: Row<"programs">, ceiling: Visibility): Promise<string[]> {
  const opps = await ctx.repos.table("opportunities").find({ program_id: program.id, workspace_id: program.workspace_id });
  const lowered: string[] = [];
  for (const opp of opps) {
    const from = visibilityOf(opp);
    if (!moreVisible(from, ceiling)) continue;
    const applyAccess = ceiling === "private" && applyAccessOf(opp) === "open" ? "invited" : applyAccessOf(opp);
    await ctx.repos.table("opportunities").update(
      { id: opp.id },
      { visibility: ceiling, apply_access: applyAccess, publish: publishForVisibility(ceiling, opp.publish) as Row<"opportunities">["publish"] },
    );
    await audit(ctx, "opportunity.visibility_lowered", "opportunity", opp.id, { from, to: ceiling, programId: program.id, applyAccess });
    lowered.push(opp.id);
  }
  return lowered;
}
