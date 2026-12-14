// SPDX-License-Identifier: AGPL-3.0-only
// A lottery locks when its stage opens, waits for the beacon, and runs once. A review stage is left alone.
import { WORKSPACE_CLAIM } from "../src/auth/scopes.ts";
import { CLIENT_AGENT, USER_ADMIN, WS_APPLICANT, WS_FUNDER, harness, type Harness } from "./helpers.ts";
import { scenario, type Scenario } from "./scenario.ts";
import { beforeEach, describe, expect, it } from "vitest";

describe("lotteries", () => {
  let h: Harness;
  let s: Scenario;
  beforeEach(async () => {
    h = await harness();
    s = await scenario(h);
  });

  const codeOf = (r: { body: unknown }) => (r.body as { errors?: { code: string }[] } | null)?.errors?.[0]?.code;

  it("leaves a review stage alone, locks after open, and runs once", async () => {
    expect(await h.repos.table("selection_draws").count({})).toBe(0);
    const review = await s.call<{ data: { method: string } }>(s.funder, "GET", `/gms/competitions/${s.compId}/selection?stage=full`);
    expect(review.status).toBe(200);
    expect(review.body.data.method).toBe("review");

    h.clock.now = new Date("2027-01-15T00:00:00Z");
    const saved = await s.call<{ data: { method: string; locked: boolean } }>(s.funder, "PUT", `/gms/competitions/${s.compId}/selection`, { stage: "loi", selection: { method: "lottery", slots: 1, alternates: 0 } });
    expect(saved.status).toBe(200);
    expect(saved.body.data).toMatchObject({ method: "lottery", locked: false });
    const invalid = await s.call(s.funder, "PUT", `/gms/competitions/${s.compId}/selection`, { stage: "loi", selection: { method: "lottery" } });
    expect(invalid.status).toBe(422);
    expect(codeOf(invalid)).toBe("rules_invalid");

    h.clock.now = new Date("2027-04-16T17:00:00Z");
    const locked = await s.call(s.funder, "PUT", `/gms/competitions/${s.compId}/selection`, { stage: "loi", selection: { method: "lottery", slots: 2 } });
    expect(locked.status).toBe(409);
    expect(codeOf(locked)).toBe("selection_rules_locked");

    const notLottery = await s.call(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "full" });
    expect(notLottery.status).toBe(409);
    expect(codeOf(notLottery)).toBe("not_a_lottery");

    const waiting = await s.call(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi" });
    expect(waiting.status).toBe(409);
    expect(codeOf(waiting)).toBe("beacon_missing");
    const row = (await h.repos.table("selection_draws").find({ competition_id: s.uuid.comp }))[0]!;
    expect(row.commit).toMatch(/^[0-9a-f]{64}$/);
    expect(row.result).toBeNull();

    const agent = await h.forge({ sub: USER_ADMIN, client_id: CLIENT_AGENT, scope: `decisions:write competitions:read approvals:bypass`, [WORKSPACE_CLAIM]: WS_FUNDER, jti: "tok-draw-agent" });
    const refused = await s.call({ Authorization: `Bearer ${agent}`, "X-GMS-Workspace": WS_FUNDER, "Content-Type": "application/json" }, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi" });
    expect(refused.status).toBe(403);
    expect(codeOf(refused)).toBe("approval_required");

    const mcp = await h.request("/mcp", {
      method: "POST",
      headers: { Authorization: `Bearer ${agent}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "run_draw", arguments: { competitionId: s.compId, stage: "loi" } } }),
    });
    const rpc = (await mcp.json()) as { result: { structuredContent: { status: string } } };
    expect(rpc.result.structuredContent.status).toBe("pending_approval");
    expect((await h.repos.table("selection_draws").one({ id: row.id }))!.result).toBeNull();

    const app = await h.repos.table("applications").insert({
      workspace_id: WS_FUNDER,
      applicant_workspace_id: WS_APPLICANT,
      competition_id: s.uuid.comp,
      opportunity_id: s.uuid.opp,
      title: "Health navigation",
      stage: "loi",
      status: "submitted",
      cg_status: "submitted",
      submitted_at: "2027-04-01T00:00:00Z",
      requested_amount_minor: 10_000,
    });
    await h.repos.table("selection_draws").update({ id: row.id }, { beacon_randomness: "0102030405060708090a0b0c0d0e0f10" });
    const unknown = await s.call(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi" });
    expect(unknown.status).toBe(409);
    expect(codeOf(unknown)).toBe("eligibility_unresolved");

    await h.repos.table("applications").update({ id: app.id }, { eligibility: { eligible: true } });
    const ran = await s.call<{ data: { result: { selected: string[] } } }>(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi" });
    expect(ran.status).toBe(200);
    expect(ran.body.data.result.selected).toEqual([`app_${app.id}`]);
    await h.repos.table("applications").insert({
      workspace_id: WS_FUNDER,
      applicant_workspace_id: WS_APPLICANT,
      competition_id: s.uuid.comp,
      opportunity_id: s.uuid.opp,
      title: "A later one",
      stage: "loi",
      status: "submitted",
      cg_status: "submitted",
      submitted_at: "2027-04-02T00:00:00Z",
      eligibility: { eligible: true },
      requested_amount_minor: 5_000,
    });
    const again = await s.call<{ data: { result: { selected: string[] } } }>(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi" });
    expect(again.body.data.result.selected).toEqual(ran.body.data.result.selected);

    const opp = await h.repos.table("opportunities").one({ id: s.uuid.opp });
    const pub = await h.request(`/gms/public/funders/riverbend/opportunities/${opp!.slug}/draw`);
    expect(pub.status).toBe(200);
    const page = (await pub.json()) as { data: { commit: string; result: { selected: string[] }; secret: string | null } };
    expect(page.data.commit).toBe(row.commit);
    expect(page.data.result.selected).toEqual([`app_${app.id}`]);
    expect(page.data.secret).toBeTruthy();
    expect(JSON.stringify(page)).not.toContain("Alder");
  });

  it("refuses a draw until near-duplicates are confirmed", async () => {
    h.clock.now = new Date("2027-01-15T00:00:00Z");
    await s.call(s.funder, "PUT", `/gms/competitions/${s.compId}/selection`, { stage: "loi", selection: { method: "lottery", slots: 1 } });
    h.clock.now = new Date("2027-04-16T17:00:00Z");
    const twin = await h.repos.table("workspaces").insert({ kind: "applicant", handle: "alder-twin", display_name: "Alder Creek Family Services" });
    const first = await h.repos.table("applications").insert({ workspace_id: WS_FUNDER, applicant_workspace_id: WS_APPLICANT, competition_id: s.uuid.comp, opportunity_id: s.uuid.opp, title: "One", stage: "loi", status: "submitted", cg_status: "submitted", submitted_at: "2027-04-01T00:00:00Z", eligibility: { eligible: true }, requested_amount_minor: 1000 });
    const second = await h.repos.table("applications").insert({ workspace_id: WS_FUNDER, applicant_workspace_id: twin.id, competition_id: s.uuid.comp, opportunity_id: s.uuid.opp, title: "Two", stage: "loi", status: "submitted", cg_status: "submitted", submitted_at: "2027-04-02T00:00:00Z", eligibility: { eligible: true }, requested_amount_minor: 1000 });
    await s.call(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi" });
    const row = (await h.repos.table("selection_draws").find({ competition_id: s.uuid.comp }))[0]!;
    await h.repos.table("selection_draws").update({ id: row.id }, { beacon_randomness: "ab" });
    const held = await s.call(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi" });
    expect(held.status).toBe(409);
    expect(codeOf(held)).toBe("near_duplicates");
    const confirmed = await s.call<{ data: { result: { selected: string[] } } }>(s.funder, "POST", `/gms/competitions/${s.compId}/draw`, { stage: "loi", confirmedIds: [`app_${first.id}`, `app_${second.id}`] });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.data.result.selected).toHaveLength(1);
  });
});
