// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { apiId } from "../src/lib/ids.ts";
import { blendSponsorTaxStatus } from "../src/services/applicant-collaboration.ts";
import { WS_APPLICANT, WS_FUNDER, WS_OTHER, USER_ADMIN, USER_OFFICER, bearer, harness, type Harness } from "./helpers.ts";

const USER_LEAD = "77777777-7777-4777-8777-777777777777";
const USER_PARTNER = "88888888-8888-4888-8888-888888888888";
const USER_SPONSOR = "99999999-9999-4999-8999-999999999999";
const USER_OTHER = "12121212-1212-4212-8212-121212121212";
const WS_PARTNER = "13131313-1313-4313-8313-131313131313";
const WS_SPONSOR = "14141414-1414-4414-8414-141414141414";

const codeOf = (body: unknown) => (body as { errors?: { code: string }[] } | null)?.errors?.[0]?.code;
const dataOf = <T>(body: unknown) => (body as { data: T }).data;

async function call(h: Harness, userId: string, workspaceId: string, method: string, path: string, body?: unknown) {
  const token = await h.session(userId);
  const res = await h.request(path, {
    method,
    headers: { ...bearer(token, { "X-GMS-Workspace": workspaceId }).headers, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: (await res.json().catch(() => null)) as unknown };
}

async function seed(h: Harness) {
  await h.repos.table("workspace_members").insert({ workspace_id: WS_APPLICANT, user_id: USER_LEAD, role: "admin" });
  await h.repos.table("workspaces").insert({ id: WS_PARTNER, kind: "applicant", handle: "harbor-light", display_name: "Harbor Light", passport_org_id: "passport-harbor" });
  await h.repos.table("workspaces").insert({
    id: WS_SPONSOR,
    kind: "applicant",
    handle: "north-sponsor",
    display_name: "North Sponsor",
    passport_org_id: "passport-sponsor",
    profile_projection: { fields: [{ path: "/commonApp/irs/subsection", value: "03" }] },
  });
  await h.repos.table("workspace_members").insert({ workspace_id: WS_PARTNER, user_id: USER_PARTNER, role: "admin" });
  await h.repos.table("workspace_members").insert({ workspace_id: WS_SPONSOR, user_id: USER_SPONSOR, role: "admin" });
  await h.repos.table("workspace_members").insert({ workspace_id: WS_OTHER, user_id: USER_OTHER, role: "admin" });
  const opportunity = await h.repos.table("opportunities").insert({ workspace_id: WS_FUNDER, slug: "valley-clinic", title: "Valley clinic", eligibility_rules: { all: [{ path: "profile.commonApp.irs.subsection", op: "eq", value: "03" }] } });
  const form = await h.repos.table("forms").insert({ workspace_id: WS_FUNDER, title: "Valley form" });
  const competition = await h.repos.table("competitions").insert({ workspace_id: WS_FUNDER, opportunity_id: opportunity.id, title: "Valley clinic", status: "open", coi_policy_required: false, stages: [{ key: "apply", forms: {} }] });
  const application = await h.repos.table("applications").insert({
    workspace_id: WS_FUNDER,
    applicant_workspace_id: WS_APPLICANT,
    competition_id: competition.id,
    opportunity_id: opportunity.id,
    stage: "apply",
    title: "Valley clinic van",
    status: "draft",
  });
  await h.repos.table("form_responses").insert({ workspace_id: WS_FUNDER, application_id: application.id, form_id: form.id, form_version: 1, response: { note: "A van" } });
  return { opportunity, form, competition, application };
}

describe("applicant collaboration", () => {
  it("lets an editor change an answer and refuses submit, withdraw, and a commenter", async () => {
    const h = await harness();
    const { application, form } = await seed(h);
    const invited = await call(h, USER_LEAD, WS_APPLICANT, "POST", `/gms/applications/${application.id}/collaborators`, { granteeWorkspaceId: WS_PARTNER, role: "editor" });
    expect(invited.status, JSON.stringify(invited.body)).toBe(201);

    const edited = await call(h, USER_PARTNER, WS_PARTNER, "PUT", `/common-grants/applications/${application.id}/forms/${form.id}`, { response: { note: "A van for the valley" } });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    const edits = await h.repos.table("application_edits").find({ application_id: application.id });
    expect(edits).toHaveLength(1);
    expect(edits[0]?.path).toBe("/note");
    expect(edits[0]?.editor_workspace_id).toBe(WS_PARTNER);

    const submitted = await call(h, USER_PARTNER, WS_PARTNER, "PUT", `/common-grants/applications/${application.id}/submit`);
    expect(submitted.status).toBe(403);
    expect(codeOf(submitted.body)).toBe("insufficient_role");
    const withdrawn = await call(h, USER_PARTNER, WS_PARTNER, "POST", `/gms/my/applications/${apiId("application", application.id)}/withdraw`);
    expect(withdrawn.status).toBe(403);
    expect(codeOf(withdrawn.body)).toBe("insufficient_role");

    const commenter = await h.repos.table("workspaces").insert({ id: "15151515-1515-4515-8515-151515151515", kind: "applicant", handle: "commenter", display_name: "Commenter" });
    await h.repos.table("workspace_members").insert({ workspace_id: commenter.id, user_id: USER_OFFICER, role: "admin" });
    await call(h, USER_LEAD, WS_APPLICANT, "POST", `/gms/applications/${application.id}/collaborators`, { granteeWorkspaceId: commenter.id, role: "commenter" });
    const blocked = await call(h, USER_OFFICER, commenter.id, "PUT", `/common-grants/applications/${application.id}/forms/${form.id}`, { response: { note: "No" } });
    expect(blocked.status).toBe(403);
    expect(codeOf(blocked.body)).toBe("insufficient_role");
  });

  it("names a partner on the application and validates that projection", async () => {
    const h = await harness();
    const { application } = await seed(h);
    const added = await call(h, USER_LEAD, WS_APPLICANT, "POST", `/gms/applications/${application.id}/partners`, { partnerWorkspaceId: WS_PARTNER, role: "partner" });
    expect(added.status, JSON.stringify(added.body)).toBe(201);
    expect(dataOf<{ verified: boolean; status: string }>(added.body).verified).toBe(true);
    expect(dataOf<{ status: string }>(added.body).status).toBe("pending");

    const projected = await call(h, USER_LEAD, WS_APPLICANT, "GET", `/common-grants/applications/${application.id}`);
    expect(projected.status, JSON.stringify(projected.body)).toBe(200);
    const gms = (dataOf<{ customFields: { gms: { value: { partners?: { name: string; verified: boolean }[] } } } }>(projected.body)).customFields.gms.value;
    expect(gms.partners?.[0]?.name).toBe("Harbor Light");
    expect(gms.partners?.[0]?.verified).toBe(true);

    const partnerId = (await h.repos.table("application_partners").find({ application_id: application.id }))[0]?.id;
    const confirmed = await call(h, USER_PARTNER, WS_PARTNER, "POST", `/gms/applications/${application.id}/partners/${partnerId}/confirm`, { accept: true });
    expect(confirmed.status, JSON.stringify(confirmed.body)).toBe(200);
    expect(dataOf<{ status: string }>(confirmed.body).status).toBe("confirmed");
  });

  it("refuses submit until the sponsor approves, then awards the sponsor", async () => {
    const h = await harness();
    const { application } = await seed(h);
    const named = await call(h, USER_LEAD, WS_APPLICANT, "POST", `/gms/applications/${application.id}/sponsor`, {
      sponsorWorkspaceId: WS_SPONSOR,
      name: "Valley clinic van",
      description: "A mobile clinic",
      contactEmail: "clinic@sponsor.example",
    });
    expect(named.status, JSON.stringify(named.body)).toBe(201);

    const early = await call(h, USER_LEAD, WS_APPLICANT, "PUT", `/common-grants/applications/${application.id}/submit`);
    expect(early.status, JSON.stringify(early.body)).toBe(409);
    expect(codeOf(early.body)).toBe("guard_failed");

    const approved = await call(h, USER_SPONSOR, WS_SPONSOR, "POST", `/gms/applications/${application.id}/sponsor/approve`);
    expect(approved.status, JSON.stringify(approved.body)).toBe(200);
    const submitted = await call(h, USER_LEAD, WS_APPLICANT, "PUT", `/common-grants/applications/${application.id}/submit`);
    expect(submitted.status, JSON.stringify(submitted.body)).toBe(200);
    const row = await h.repos.table("applications").one({ id: application.id });
    expect(row?.status).toBe("submitted");
    const eligibility = row?.eligibility as { results?: { outcome?: string }[] } | null;
    expect(eligibility?.results?.[0]?.outcome).toBe("pass");

    await h.repos.table("applications").update({ id: application.id }, { status: "accepted" });
    const award = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/awards", { applicationId: apiId("application", application.id), amountMinor: 2500000, currency: "USD" });
    expect(award.status, JSON.stringify(award.body)).toBe(201);
    const stored = await h.repos.table("awards").find({ application_id: application.id });
    expect(stored[0]?.recipient_workspace_id).toBe(WS_SPONSOR);
  });

  it("sends one report to two funders, each with their own consent, and still refuses a reference copy", async () => {
    const h = await harness();
    await seed(h);
    const sourceAward = await h.repos.table("awards").insert({ workspace_id: WS_FUNDER, recipient_workspace_id: WS_APPLICANT, title: "Riverbend award", public_slug: "river-award" });
    const form = await h.repos.table("forms").insert({ workspace_id: WS_FUNDER, title: "Progress" });
    const source = await h.repos.table("submissions").insert({ workspace_id: WS_FUNDER, award_id: sourceAward.id, status: "accepted", submitted_at: "2027-04-01T00:00:00.000Z" });
    await h.repos.table("form_responses").insert({ workspace_id: WS_FUNDER, submission_id: source.id, form_id: form.id, form_version: 1, response: { narrative: "We served 40 families" }, status: "complete" });
    const otherAward = await h.repos.table("awards").insert({ workspace_id: WS_OTHER, recipient_workspace_id: WS_APPLICANT, title: "Cascade award", public_slug: "cascade-award" });
    const thirdId = "16161616-1616-4616-8616-161616161616";
    await h.repos.table("workspaces").insert({ id: thirdId, kind: "funder", handle: "third-funder", display_name: "Third Funder" });
    const thirdAward = await h.repos.table("awards").insert({ workspace_id: thirdId, recipient_workspace_id: WS_APPLICANT, title: "Third award", public_slug: "third-award" });
    const otherReq = await h.repos.table("requirements").insert({ workspace_id: WS_OTHER, award_id: otherAward.id, type: "report", title: "Cascade progress", status: "due" });
    const thirdReq = await h.repos.table("requirements").insert({ workspace_id: thirdId, award_id: thirdAward.id, type: "report", title: "Third progress", status: "due" });

    const sent = await call(h, USER_LEAD, WS_APPLICANT, "POST", `/gms/submissions/${source.id}/share-report`, {
      targets: [
        { requirementId: otherReq.id, addendum: { extra: "Cascade only" } },
        { requirementId: thirdReq.id },
      ],
    });
    expect(sent.status, JSON.stringify(sent.body)).toBe(201);
    const copies = await h.repos.table("submissions").find({ shared_from_submission_id: source.id });
    expect(copies).toHaveLength(2);
    const otherCopy = copies.find((c) => c.workspace_id === WS_OTHER);
    const thirdCopy = copies.find((c) => c.workspace_id === thirdId);
    const otherResponse = await h.repos.table("form_responses").one({ submission_id: otherCopy!.id });
    const thirdResponse = await h.repos.table("form_responses").one({ submission_id: thirdCopy!.id });
    expect((otherResponse?.response as { extra?: string }).extra).toBe("Cascade only");
    expect((thirdResponse?.response as { extra?: string }).extra).toBeUndefined();
    expect((thirdResponse?.response as { narrative?: string }).narrative).toBe("We served 40 families");
    const consents = await h.repos.table("consents").find({ applicant_workspace_id: WS_APPLICANT, basis: "shared_submission" });
    expect(consents.map((c) => c.funder_workspace_id).sort()).toEqual([WS_OTHER, thirdId].sort());
    expect((await h.repos.table("requirements").one({ id: otherReq.id }))?.status).toBe("submitted");
    expect((await h.repos.table("requirements").one({ id: thirdReq.id }))?.status).toBe("submitted");

    const accepted = await call(h, USER_OTHER, WS_OTHER, "POST", `/gms/submissions/${apiId("submission", otherCopy!.id)}/accept`, {});
    expect(accepted.status, JSON.stringify(accepted.body)).toBe(200);

    const shared = await call(h, USER_LEAD, WS_APPLICANT, "POST", `/gms/my/submissions/${apiId("submission", source.id)}/share`, { funderWorkspaceId: WS_FUNDER });
    expect(shared.status, JSON.stringify(shared.body)).toBe(409);
    const reference = await h.repos.table("submissions").insert({ workspace_id: WS_FUNDER, requirement_id: null, award_id: null, status: "submitted", shared_from_submission_id: source.id });
    const refused = await call(h, USER_ADMIN, WS_FUNDER, "POST", `/gms/submissions/${apiId("submission", reference.id)}/accept`, {});
    expect(refused.status).toBe(409);
    expect(codeOf(refused.body)).toBe("shared_submission");
  });

  it("copies a shared answer into the receiving workspace", async () => {
    const h = await harness();
    await seed(h);
    const answer = await h.repos.table("answers").insert({ workspace_id: WS_APPLICANT, key: "mission", title: "Our mission", body: "We run a clinic." });
    const share = await h.repos.table("shares").insert({ owner_workspace_id: WS_APPLICANT, object_type: "answer", object_id: answer.id, grantee_workspace_id: WS_PARTNER, role: "viewer" });
    const copied = await call(h, USER_PARTNER, WS_PARTNER, "POST", "/gms/library/copies", { shareId: share.id });
    expect(copied.status, JSON.stringify(copied.body)).toBe(201);
    const mine = await h.repos.table("answers").find({ workspace_id: WS_PARTNER });
    expect(mine).toHaveLength(1);
    expect(mine[0]?.body).toBe("We run a clinic.");
    expect(mine[0]?.id).not.toBe(answer.id);
  });

  it("keeps the project's profile and uses the sponsor's tax status", () => {
    const blended = blendSponsorTaxStatus({ commonApp: { financials: { budget: 10 }, irs: { subsection: "04" } } }, { subsection: "03" });
    const profile = blended as { commonApp: { financials: { budget: number }; irs: { subsection: string } } };
    expect(profile.commonApp.irs.subsection).toBe("03");
    expect(profile.commonApp.financials.budget).toBe(10);
  });
});
