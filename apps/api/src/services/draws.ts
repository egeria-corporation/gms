// SPDX-License-Identifier: AGPL-3.0-only
// Lotteries. Rules lock when the stage opens: the secret is encrypted and its SHA-256 commit is
// public immediately. runDraw waits for the drand mainnet beacon, then writes one draw and draft
// decisions (approve, waitlist, decline). A second run returns the first result. No redraw.
import { b64url, decryptSecret, encryptSecret } from "@gms/passport-client";
import { DRAND_CHAIN, DRAND_GENESIS, DRAND_PERIOD_SECONDS, beaconRoundAfterClose, commitOf, draw, poolHashOf, type DrawEntry, type DrawOutcome } from "@gms/selection";
import { z } from "zod";
import { ApiError } from "../lib/errors.ts";
import { apiId } from "../lib/ids.ts";
import { STAFF_ROLES } from "./awards.ts";
import { audit, authorize, emit, required, type ServiceContext } from "./context.ts";
import { proposeDecisions } from "./decisions.ts";
import type { Row } from "./repos/types.ts";
import { isLottery, rulesProblem, selectionInput, selectionOf, type SelectionRules, type StoredSelection } from "./selection-rules.ts";

type Comp = Row<"competitions">;
type App = Row<"applications">;
type DrawRow = Row<"selection_draws">;
type J = DrawRow["rules"];
type Stage = { key: string; label?: string; opens?: string | null; closes?: string | null; selection?: unknown };

const stagesOf = (c: Comp): Stage[] => (Array.isArray(c.stages) ? (c.stages as unknown as Stage[]) : []);
const stageHasOpened = (stage: Stage, now: Date): boolean => !stage.opens || Date.parse(stage.opens) <= now.getTime();

function requirePerson(ctx: ServiceContext, what: string): void {
  if (ctx.actor.kind === "user" || ctx.actor.kind === "system") return;
  throw new ApiError(403, "approval_required", `${what} needs a person's approval. Call the MCP tool, which files the approval request, or do it in the GMS`);
}

async function own(ctx: ServiceContext, id: string): Promise<Comp> {
  const ws = await authorize(ctx, { scope: "competitions:read", kind: "funder", roles: [...STAFF_ROLES, "finance", "observer", "auditor"] });
  return required(await ctx.repos.table("competitions").one({ id, workspace_id: ws.id }), "Competition");
}

function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function hostOf(raw: string | null): string | null {
  if (!raw) return null;
  try {
    return new URL(raw.includes("://") ? raw : `https://${raw}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

function websiteOf(ws: Row<"workspaces">): string | null {
  const p = ws.self_declared_profile;
  if (!p || typeof p !== "object" || Array.isArray(p)) return null;
  const site = (p as { website?: unknown }).website;
  return typeof site === "string" ? site : null;
}

function orgKey(ws: Row<"workspaces">): string {
  if (ws.passport_org_id) return `passport:${ws.passport_org_id}`;
  if (ws.ein) return `ein:${ws.ein}`;
  return `workspace:${ws.id}`;
}

function eligibleOf(value: unknown): "eligible" | "ineligible" | "unknown" {
  if (!value || typeof value !== "object") return "unknown";
  const v = (value as { eligible?: unknown }).eligible;
  if (v === true) return "eligible";
  if (v === false) return "ineligible";
  return "unknown";
}

function weightFor(tags: readonly string[], rules: SelectionRules): number {
  let w = 1;
  for (const tag of tags) {
    const direct = /^weight:([1-5])$/.exec(tag);
    if (direct?.[1]) w = Math.max(w, Number(direct[1]));
    const named = rules.weights?.find((x) => x.tag === tag);
    if (named) w = Math.max(w, named.weight);
  }
  return w;
}

function stratumFor(tags: readonly string[]): string | undefined {
  const tag = tags.find((t) => t.startsWith("stratum:"));
  return tag ? tag.slice("stratum:".length) : undefined;
}

interface PoolApp {
  app: App;
  org: string;
  name: string;
  host: string | null;
}

async function poolOf(ctx: Pick<ServiceContext, "repos">, competition: Comp, stageKey: string, rules: SelectionRules) {
  const apps = (await ctx.repos.table("applications").find({ workspace_id: competition.workspace_id, competition_id: competition.id, stage: stageKey })).filter((a) => a.submitted_at && !a.withdrawn_at && a.status !== "withdrawn");
  const unknowns: string[] = [];
  const candidates: PoolApp[] = [];
  for (const app of apps) {
    const state = eligibleOf(app.eligibility);
    if (state === "ineligible") continue;
    if (state === "unknown") {
      unknowns.push(app.id);
      continue;
    }
    const ws = required(await ctx.repos.table("workspaces").one({ id: app.applicant_workspace_id }), "Applicant");
    candidates.push({ app, org: orgKey(ws), name: normName(ws.display_name), host: hostOf(websiteOf(ws)) });
  }
  candidates.sort((a, b) => (a.app.submitted_at ?? "").localeCompare(b.app.submitted_at ?? "") || a.app.id.localeCompare(b.app.id));
  const seenOrg = new Set<string>();
  const kept: PoolApp[] = [];
  for (const row of candidates) {
    if (seenOrg.has(row.org)) continue;
    seenOrg.add(row.org);
    kept.push(row);
  }
  const clusters: string[][] = [];
  const flagged = new Set<string>();
  for (let i = 0; i < kept.length; i++) {
    for (let j = i + 1; j < kept.length; j++) {
      const left = kept[i];
      const right = kept[j];
      if (!left || !right || left.org === right.org) continue;
      const sameName = left.name.length >= 3 && left.name === right.name;
      const sameSite = !!left.host && left.host === right.host;
      if (!sameName && !sameSite) continue;
      if (flagged.has(left.app.id) || flagged.has(right.app.id)) continue;
      flagged.add(left.app.id);
      flagged.add(right.app.id);
      clusters.push([left.app.id, right.app.id]);
    }
  }
  const entries: DrawEntry[] = kept.map((row) => ({
    id: row.app.id,
    weight: weightFor(row.app.tags, rules),
    ...(stratumFor(row.app.tags) ? { stratum: stratumFor(row.app.tags) } : {}),
    amountMinor: row.app.requested_amount_minor ?? rules.fixedAmountMinor ?? 0,
  }));
  return { unknowns, clusters, entries, kept };
}

const viewRules = (rules: StoredSelection) => ({
  method: rules.method,
  ...(rules.slots !== undefined ? { slots: rules.slots } : {}),
  ...(rules.budgetMinor !== undefined ? { budgetMinor: rules.budgetMinor } : {}),
  ...(rules.strata ? { strata: rules.strata } : {}),
  ...(rules.weights ? { weights: rules.weights } : {}),
  alternates: rules.alternates ?? 0,
  ...(rules.fixedAmountMinor !== undefined ? { fixedAmountMinor: rules.fixedAmountMinor } : {}),
  ...(rules.announceAt ? { announceAt: rules.announceAt } : {}),
  ...(rules.commit ? { commit: rules.commit } : {}),
  ...(rules.beaconRound !== undefined ? { beaconRound: rules.beaconRound } : {}),
});

export async function getSelectionRules(ctx: ServiceContext, competitionId: string, stageKey: string) {
  const competition = await own(ctx, competitionId);
  const stage = required(stagesOf(competition).find((s) => s.key === stageKey), "Stage");
  const rules = selectionOf(stage);
  const row = await ctx.repos.table("selection_draws").one({ competition_id: competition.id, stage_key: stageKey });
  return { stage: stageKey, ...viewRules(rules), locked: !!row, ...(row ? { commit: row.commit, beaconRound: row.beacon_round } : {}) };
}

export const saveSelectionInput = z.object({ stage: z.string().min(1).max(40), selection: selectionInput }).strict();

/** Save rules while the stage is still closed. Once it has opened, the answer is 409. */
export async function saveSelection(ctx: ServiceContext, competitionId: string, input: z.output<typeof saveSelectionInput>) {
  const ws = await authorize(ctx, { scope: "competitions:write", kind: "funder", roles: STAFF_ROLES });
  const competition = required(await ctx.repos.table("competitions").one({ id: competitionId, workspace_id: ws.id }), "Competition");
  const stages = stagesOf(competition);
  const stage = required(stages.find((s) => s.key === input.stage), "Stage");
  const existing = await ctx.repos.table("selection_draws").one({ competition_id: competition.id, stage_key: stage.key });
  if (existing || (competition.status !== "draft" && stageHasOpened(stage, ctx.now()))) throw new ApiError(409, "selection_rules_locked", "Selection rules lock when the stage opens");
  const problem = rulesProblem(input.selection);
  if (problem) throw new ApiError(422, "rules_invalid", problem);
  const next = stages.map((s) => (s.key === stage.key ? { ...s, selection: input.selection } : s));
  await ctx.repos.table("competitions").update({ id: competition.id }, { stages: next as unknown as Comp["stages"] });
  await audit(ctx, "selection.rules_saved", "competition", competition.id, { stage: stage.key, method: input.selection.method });
  return getSelectionRules(ctx, competitionId, stage.key);
}

/** Create the secret and the public commit for every lottery stage that has opened and is not locked yet. */
export async function lockDueStages(ctx: ServiceContext, competition: Comp, opts?: { opening?: boolean }): Promise<number> {
  if (competition.status !== "open" && !opts?.opening) return 0;
  if (!ctx.config.credentialsKey) {
    const needs = stagesOf(competition).some((s) => isLottery(selectionOf(s).method) && stageHasOpened(s, ctx.now()));
    if (needs) throw new ApiError(503, "credentials_not_configured", "This server cannot store the draw secret");
    return 0;
  }
  let locked = 0;
  const stages = stagesOf(competition);
  let changed = false;
  for (const stage of stages) {
    const rules = selectionOf(stage);
    if (!isLottery(rules.method) || !stageHasOpened(stage, ctx.now())) continue;
    const problem = rulesProblem(rules);
    if (problem) throw new ApiError(422, "rules_invalid", problem);
    const existing = await ctx.repos.table("selection_draws").one({ competition_id: competition.id, stage_key: stage.key });
    if (existing) continue;
    const secret = b64url(crypto.getRandomValues(new Uint8Array(32)));
    const commit = await commitOf(secret);
    const beaconRound = beaconRoundAfterClose(stage.closes ?? new Date(ctx.now().getTime() + 24 * 60 * 60 * 1000).toISOString());
    await ctx.repos.table("selection_draws").insert({
      workspace_id: competition.workspace_id,
      competition_id: competition.id,
      stage_key: stage.key,
      rules: { ...rules, commit, beaconRound } as unknown as J,
      commit,
      secret_enc: await encryptSecret(secret, ctx.config.credentialsKey),
      beacon_round: beaconRound,
      announce_at: rules.announceAt ?? null,
    });
    stage.selection = { ...rules, commit, beaconRound };
    changed = true;
    locked += 1;
    await audit(ctx, "selection.locked", "competition", competition.id, { stage: stage.key, commit, beaconRound });
    await emit(ctx, "draw.locked", { competitionId: apiId("competition", competition.id), stage: stage.key, commit, beaconRound });
  }
  if (changed) await ctx.repos.table("competitions").update({ id: competition.id }, { stages: stages as unknown as Comp["stages"] });
  return locked;
}

export async function previewPool(ctx: ServiceContext, competitionId: string, stageKey: string) {
  const competition = await own(ctx, competitionId);
  const stage = required(stagesOf(competition).find((s) => s.key === stageKey), "Stage");
  const rules = selectionOf(stage);
  if (!isLottery(rules.method)) return { stage: stageKey, method: rules.method, ready: true, unknowns: [], nearDuplicates: [], pool: [] };
  const pool = await poolOf(ctx, competition, stageKey, rules);
  return {
    stage: stageKey,
    method: rules.method,
    ready: pool.unknowns.length === 0 && pool.clusters.length === 0,
    unknowns: pool.unknowns.map((id) => apiId("application", id)),
    nearDuplicates: pool.clusters.map((ids) => ids.map((id) => apiId("application", id))),
    pool: pool.entries.map((e) => ({ id: apiId("application", e.id), weight: e.weight ?? 1, ...(e.stratum ? { stratum: e.stratum } : {}), amountMinor: e.amountMinor ?? 0 })),
  };
}

const drawInput = z.object({ stage: z.string().min(1).max(40), confirmedIds: z.array(z.string()).max(500).optional() }).strict();
export { drawInput as runDrawInput };

async function proposalsFor(ctx: ServiceContext, competition: Comp, rules: SelectionRules, outcome: DrawOutcome) {
  const amountOf = new Map<string, number | null>();
  for (const id of [...outcome.selected, ...outcome.alternates.map((a) => a.id), ...outcome.rest]) {
    const app = required(await ctx.repos.table("applications").one({ id }), "Application");
    amountOf.set(id, app.requested_amount_minor ?? rules.fixedAmountMinor ?? null);
  }
  for (const id of outcome.selected) {
    if (amountOf.get(id) == null) throw new ApiError(422, "amount_required", "A selected application needs a requested amount or a fixed amount on the rules");
  }
  const proposals = [
    ...outcome.selected.map((id) => ({ applicationUuid: id, outcome: "approve" as const, amountMinor: amountOf.get(id)!, conditions: [] as string[], rationale: "Drawn" })),
    ...outcome.alternates.map((a) => ({ applicationUuid: a.id, outcome: "waitlist" as const, conditions: [] as string[], rationale: `Alternate ${a.position}` })),
    ...outcome.rest.map((id) => ({ applicationUuid: id, outcome: "decline" as const, conditions: [] as string[], rationale: "Not drawn" })),
  ];
  if (!proposals.length) throw new ApiError(409, "empty_pool", "No eligible submitted application is in this draw");
  await proposeDecisions(ctx, competition.id, proposals);
}

function storedOutcome(outcome: DrawOutcome): DrawOutcome {
  return { commit: outcome.commit, poolHash: outcome.poolHash, seed: outcome.seed, ordered: outcome.ordered, selected: outcome.selected, alternates: outcome.alternates, rest: outcome.rest };
}

function outcomeOf(row: DrawRow): DrawOutcome | null {
  const r = row.result;
  if (!r || typeof r !== "object") return null;
  return r as unknown as DrawOutcome;
}

const drawView = (row: DrawRow, outcome: DrawOutcome | null) => ({
  id: row.id,
  competitionId: apiId("competition", row.competition_id),
  stage: row.stage_key,
  commit: row.commit,
  beaconRound: row.beacon_round,
  beaconRandomness: row.beacon_randomness,
  poolHash: row.pool_hash,
  announceAt: row.announce_at,
  result: outcome
    ? {
        ordered: outcome.ordered.map((id) => apiId("application", id)),
        selected: outcome.selected.map((id) => apiId("application", id)),
        alternates: outcome.alternates.map((a) => ({ id: apiId("application", a.id), position: a.position })),
        rest: outcome.rest.map((id) => apiId("application", id)),
      }
    : null,
});

/** Run the draw once. A second call returns the stored result and does not write again. */
export async function runDraw(ctx: ServiceContext, competitionId: string, input: z.output<typeof drawInput>) {
  requirePerson(ctx, "Running a draw");
  const ws = await authorize(ctx, { scope: "decisions:write", kind: "funder", roles: STAFF_ROLES });
  const competition = required(await ctx.repos.table("competitions").one({ id: competitionId, workspace_id: ws.id }), "Competition");
  const stage = required(stagesOf(competition).find((s) => s.key === input.stage), "Stage");
  const rules = selectionOf(stage);
  if (!isLottery(rules.method)) throw new ApiError(409, "not_a_lottery", "This stage is decided by review");
  if (competition.status === "draft" || !stageHasOpened(stage, ctx.now())) throw new ApiError(409, "draw_not_ready", "The draw waits until the stage has opened");
  await lockDueStages(ctx, competition);
  let row = required(await ctx.repos.table("selection_draws").one({ competition_id: competition.id, stage_key: stage.key }), "Draw");
  const existing = outcomeOf(row);
  if (existing) return drawView(row, existing);
  if (!row.beacon_randomness && ctx.ports.drand) {
    const value = await ctx.ports.drand.fetch(row.beacon_round);
    if (value) {
      const [saved] = await ctx.repos.table("selection_draws").update({ id: row.id }, { beacon_randomness: value });
      if (saved) row = saved;
    }
  }
  if (!row.beacon_randomness) throw new ApiError(409, "beacon_missing", `The public randomness for round ${row.beacon_round} is not available yet. The draw waits.`);
  const pool = await poolOf(ctx, competition, stage.key, rules);
  if (pool.unknowns.length) throw new ApiError(409, "eligibility_unresolved", "Run draw stays off while an application's eligibility is unknown");
  const confirmed = new Set((input.confirmedIds ?? []).map((id) => id.replace(/^app_/, "")));
  const open = pool.clusters.filter((ids) => ids.some((id) => !confirmed.has(id)));
  if (open.length) throw new ApiError(409, "near_duplicates", "Confirm applications that share a name or a website before the draw", open.map((ids) => ({ code: "near_duplicates", detail: ids.map((id) => apiId("application", id)).join(",") })));
  if (!pool.entries.length) throw new ApiError(409, "empty_pool", "No eligible submitted application is in this draw");
  if (!ctx.config.credentialsKey) throw new ApiError(503, "credentials_not_configured", "This server cannot read the draw secret");
  const secret = await decryptSecret(row.secret_enc, ctx.config.credentialsKey);
  const outcome = await draw(pool.entries, { ...(rules.slots !== undefined ? { slots: rules.slots } : {}), ...(rules.budgetMinor !== undefined ? { budgetMinor: rules.budgetMinor } : {}), ...(rules.strata ? { strata: rules.strata } : {}), alternates: rules.alternates ?? 0 }, secret, row.beacon_randomness);
  if (outcome.commit !== row.commit) throw new ApiError(409, "commit_mismatch", "The stored commit does not match the secret");
  await proposalsFor(ctx, competition, rules, outcome);
  const [saved] = await ctx.repos.table("selection_draws").update({ id: row.id, result: null }, { result: storedOutcome(outcome) as unknown as J, pool_ids: outcome.ordered, pool_hash: outcome.poolHash });
  await audit(ctx, "selection.drawn", "competition", competition.id, { stage: stage.key, selected: outcome.selected.length, alternates: outcome.alternates.length });
  await emit(ctx, "draw.ran", { competitionId: apiId("competition", competition.id), stage: stage.key, commit: row.commit });
  return drawView(saved ?? row, outcome);
}

export async function getDraw(ctx: ServiceContext, competitionId: string, stageKey: string) {
  const competition = await own(ctx, competitionId);
  const row = required(await ctx.repos.table("selection_draws").one({ competition_id: competition.id, stage_key: stageKey }), "Draw");
  return drawView(row, outcomeOf(row));
}

export const correctDrawInput = z.object({ stage: z.string().min(1).max(40), applicationId: z.string(), reason: z.string().trim().min(1).max(2000) }).strict();

/** Drop one selected application that was not eligible, and promote the next alternate. */
export async function correctDraw(ctx: ServiceContext, competitionId: string, input: z.output<typeof correctDrawInput>) {
  requirePerson(ctx, "Correcting a draw");
  const ws = await authorize(ctx, { scope: "decisions:write", kind: "funder", roles: STAFF_ROLES });
  const competition = required(await ctx.repos.table("competitions").one({ id: competitionId, workspace_id: ws.id }), "Competition");
  const rules = selectionOf(required(stagesOf(competition).find((s) => s.key === input.stage), "Stage"));
  const row = required(await ctx.repos.table("selection_draws").one({ competition_id: competition.id, stage_key: input.stage }), "Draw");
  const outcome = outcomeOf(row);
  if (!outcome) throw new ApiError(409, "draw_not_ready", "This stage has no draw to correct");
  const dropped = input.applicationId.replace(/^app_/, "");
  if (!outcome.selected.includes(dropped)) throw new ApiError(422, "not_selected", "Only a selected application can be taken out of a draw");
  const committed = await ctx.repos.table("decisions").find({ application_id: dropped, competition_id: competition.id }, { notNull: ["committed_at"] });
  if (committed.length) throw new ApiError(409, "already_decided", "A committed decision cannot be changed by correcting the draw");
  const promoted = outcome.alternates[0];
  const selected = outcome.selected.filter((id) => id !== dropped);
  if (promoted) selected.push(promoted.id);
  const alternates = outcome.alternates.slice(promoted ? 1 : 0).map((a, i) => ({ id: a.id, position: i + 1 }));
  const corrected: DrawOutcome = { ...outcome, selected, alternates, rest: [dropped, ...outcome.rest] };
  await proposalsFor(ctx, competition, rules, corrected);
  const corrections = [...(Array.isArray(row.corrections) ? (row.corrections as unknown[]) : []), { applicationId: dropped, reason: input.reason, at: ctx.now().toISOString() }];
  const [saved] = await ctx.repos.table("selection_draws").update({ id: row.id }, { result: storedOutcome(corrected) as unknown as J, corrections: corrections as unknown as J });
  await audit(ctx, "selection.corrected", "competition", competition.id, { stage: input.stage, applicationId: dropped, reason: input.reason, promoted: promoted?.id ?? null });
  await emit(ctx, "draw.corrected", { competitionId: apiId("competition", competition.id), stage: input.stage, applicationId: apiId("application", dropped) });
  return drawView(saved ?? row, corrected);
}

/** Fill beacons whose round is already due. A missing round leaves the draw waiting. */
export async function fetchDueBeacons(ctx: Pick<ServiceContext, "repos" | "now">): Promise<{ checked: number; filled: number }> {
  const rows = await ctx.repos.table("selection_draws").find({ beacon_randomness: null }, { limit: 100 });
  const due = rows.filter((r) => ctx.now().getTime() / 1000 >= DRAND_GENESIS + (r.beacon_round - 1) * DRAND_PERIOD_SECONDS);
  let filled = 0;
  for (const row of due) {
    const value = await fetchBeacon(row.beacon_round);
    if (!value) continue;
    await ctx.repos.table("selection_draws").update({ id: row.id, beacon_randomness: null }, { beacon_randomness: value });
    filled += 1;
  }
  return { checked: due.length, filled };
}

export async function fetchBeacon(round: number): Promise<string | null> {
  const url = `https://api.drand.sh/${DRAND_CHAIN}/public/${round}`;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
      if (res.status === 404) return null;
      if (!res.ok) continue;
      const body = (await res.json()) as { randomness?: unknown };
      if (typeof body.randomness === "string" && /^[0-9a-f]+$/i.test(body.randomness)) return body.randomness;
    } catch {
      // The next attempt. A draw that still has no beacon says so on the screen.
    }
  }
  return null;
}

const published = (row: DrawRow, now: Date) => row.announce_at === null || Date.parse(row.announce_at) <= now.getTime();

/** The public check. Names stay off this payload. A signed-in applicant hears their own place. */
export async function publicDraw(ctx: Pick<ServiceContext, "repos" | "config" | "now">, handle: string, slug: string, stageKey: string | undefined, viewerWorkspaceId: string | null) {
  const funder = await ctx.repos.table("workspaces").one({ handle, kind: "funder" });
  if (!funder || funder.status !== "active") throw new ApiError(404, "not_found", "Funder not found");
  const opp = await ctx.repos.table("opportunities").one({ workspace_id: funder.id, slug });
  if (!opp || !opp.published_at) throw new ApiError(404, "not_found", "Opportunity not found");
  const competitions = await ctx.repos.table("competitions").find({ workspace_id: funder.id, opportunity_id: opp.id });
  const rows = (await ctx.repos.table("selection_draws").find({ workspace_id: funder.id })).filter((r) => competitions.some((c) => c.id === r.competition_id));
  const row = stageKey ? rows.find((r) => r.stage_key === stageKey) : rows[0];
  if (!row) throw new ApiError(404, "not_found", "Draw not found");
  const competition = required(competitions.find((c) => c.id === row.competition_id), "Competition");
  const rules = selectionOf(stagesOf(competition).find((s) => s.key === row.stage_key));
  const outcome = outcomeOf(row);
  const staff = viewerWorkspaceId === funder.id;
  const show = !!outcome && (staff || published(row, ctx.now()));
  let yours: { position: number; outcome: "selected" | "alternate" | "not_drawn" } | null = null;
  if (outcome && viewerWorkspaceId && viewerWorkspaceId !== funder.id) {
    const mine = (await ctx.repos.table("applications").find({ competition_id: competition.id, applicant_workspace_id: viewerWorkspaceId })).find((a) => outcome.ordered.includes(a.id));
    if (mine) {
      const position = outcome.ordered.indexOf(mine.id) + 1;
      const kind = outcome.selected.includes(mine.id) ? "selected" : outcome.alternates.some((a) => a.id === mine.id) ? "alternate" : "not_drawn";
      yours = { position, outcome: kind };
    }
  }
  let secret: string | null = null;
  if (show && ctx.config.credentialsKey) secret = await decryptSecret(row.secret_enc, ctx.config.credentialsKey);
  const entries = show
    ? await Promise.all(
        (outcome?.ordered ?? []).map(async (id) => {
          const app = await ctx.repos.table("applications").one({ id });
          return { id: apiId("application", id), weight: weightFor(app?.tags ?? [], rules), ...(stratumFor(app?.tags ?? []) ? { stratum: stratumFor(app?.tags ?? []) } : {}), amountMinor: app?.requested_amount_minor ?? rules.fixedAmountMinor ?? 0 };
        }),
      )
    : [];
  return {
    stage: row.stage_key,
    method: rules.method,
    rules: { ...(rules.slots !== undefined ? { slots: rules.slots } : {}), ...(rules.budgetMinor !== undefined ? { budgetMinor: rules.budgetMinor } : {}), ...(rules.strata ? { strata: rules.strata } : {}), alternates: rules.alternates ?? 0 },
    commit: row.commit,
    beaconRound: row.beacon_round,
    beacon: show ? row.beacon_randomness : null,
    secret,
    entries,
    poolHash: show ? row.pool_hash ?? (await poolHashOf(outcome?.ordered ?? [])) : null,
    result: show && outcome ? { ordered: outcome.ordered.map((id) => apiId("application", id)), selected: outcome.selected.map((id) => apiId("application", id)), alternates: outcome.alternates.map((a) => ({ id: apiId("application", a.id), position: a.position })), rest: outcome.rest.map((id) => apiId("application", id)) } : null,
    waiting: show ? null : row.beacon_randomness ? "The result is set and will be published at the announced time." : `This draw is waiting for the public randomness. Round ${row.beacon_round} is not available yet.`,
    yours,
  };
}
