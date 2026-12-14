// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { apiId } from "../src/lib/ids.ts";
import { WS_APPLICANT, WS_FUNDER, WS_OTHER, USER_ADMIN, USER_OFFICER, bearer, clientCredentialsToken, harness, type Harness } from "./helpers.ts";

const USER_CASCADE = "44444444-4444-4444-8444-444444444444";
const USER_THIRD = "55555555-5555-4555-8555-555555555555";
const WS_THIRD = "66666666-6666-4666-8666-666666666666";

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
  await h.repos.table("workspace_members").insert({ workspace_id: WS_OTHER, user_id: USER_CASCADE, role: "admin" });
  await h.repos.table("workspace_members").insert({ workspace_id: WS_OTHER, user_id: USER_OFFICER, role: "program_officer" });
  await h.repos.table("workspaces").insert({ id: WS_THIRD, kind: "funder", handle: "northwind", display_name: "Northwind" });
  await h.repos.table("workspace_members").insert({ workspace_id: WS_THIRD, user_id: USER_THIRD, role: "admin" });
  h.directory.users.set(USER_CASCADE, { email: "ada@cascade.example", name: "Ada Cascade" });
  const opportunity = await h.repos.table("opportunities").insert({ workspace_id: WS_FUNDER, slug: "river-health", title: "River Health", eligibility_rules: { all: [] } });
  const form = await h.repos.table("forms").insert({ workspace_id: WS_FUNDER, title: "River health form" });
  const rubric = await h.repos.table("rubrics").insert({
    workspace_id: WS_FUNDER,
    name: "Fit",
    criteria: [{ key: "fit", label: "Fit", weight: 1, scale: { type: "numeric", min: 1, max: 5 } }],
  });
  const competition = await h.repos.table("competitions").insert({
    workspace_id: WS_FUNDER,
    opportunity_id: opportunity.id,
    title: "River Health",
    coi_policy_required: false,
    stages: [{ key: "review", rubricId: rubric.id, forms: { [form.id]: 1 } }],
  });
  const application = await h.repos.table("applications").insert({
    workspace_id: WS_FUNDER,
    applicant_workspace_id: WS_APPLICANT,
    competition_id: competition.id,
    opportunity_id: opportunity.id,
    stage: "review",
    title: "Alder Creek clinic",
    status: "submitted",
    submitted_at: "2027-04-01T00:00:00.000Z",
  });
  await h.repos.table("form_responses").insert({ workspace_id: WS_FUNDER, application_id: application.id, form_id: form.id, form_version: 1, response: { project: "A clinic van" } });
  await h.repos.table("templates").insert({ workspace_id: WS_FUNDER, name: "Award letter", kind: "award", body: "You were selected." });
  const mine = await h.repos.table("awards").insert({ workspace_id: WS_FUNDER, title: "Riverbend award", public_slug: "riverbend-award" });
  const peer = await h.repos.table("awards").insert({ workspace_id: WS_OTHER, title: "Cascade award", public_slug: "cascade-award" });
  return { opportunity, form, rubric, competition, application, mine, peer };
}

describe("funder shares", () => {
  it("lets a borrowed reviewer score one assignment and refuses the rest", async () => {
    const h = await harness();
    const { competition, application } = await seed(h);
    const created = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares", { objectType: "competition", objectId: competition.id, role: "reviewer", granteeWorkspaceId: WS_OTHER });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const shareId = dataOf<{ id: string }>(created.body).id;
    const assigned = await call(h, USER_ADMIN, WS_FUNDER, "POST", `/gms/shares/${shareId}/assign-reviewer`, { userId: USER_CASCADE });
    expect(assigned.status, JSON.stringify(assigned.body)).toBe(201);
    const assignmentId = dataOf<{ assignmentId: string }>(assigned.body).assignmentId;

    const before = await call(h, USER_CASCADE, WS_OTHER, "PATCH", `/gms/review-assignments/${assignmentId}`, { action: "declare_coi", hasConflict: false });
    expect(before.status, JSON.stringify(before.body)).toBe(404);

    const consent = await call(h, USER_OFFICER, WS_APPLICANT, "POST", `/gms/shares/${shareId}/consent`);
    expect(consent.status, JSON.stringify(consent.body)).toBe(200);

    const declared = await call(h, USER_CASCADE, WS_OTHER, "PATCH", `/gms/review-assignments/${assignmentId}`, { action: "declare_coi", hasConflict: false });
    expect(declared.status, JSON.stringify(declared.body)).toBe(200);
    const scored = await call(h, USER_CASCADE, WS_OTHER, "PATCH", `/gms/review-assignments/${assignmentId}`, { action: "submit", scores: { fit: 4 } });
    expect(scored.status, JSON.stringify(scored.body)).toBe(200);

    const unassigned = await call(h, USER_OFFICER, WS_OTHER, "PATCH", `/gms/review-assignments/${assignmentId}`, { action: "declare_coi", hasConflict: false });
    expect(unassigned.status).toBe(404);
    const advanced = await call(h, USER_CASCADE, WS_OTHER, "POST", `/gms/applications/${apiId("application", application.id)}/advance`, { toStage: "review" });
    expect(advanced.status).toBe(404);
    const decided = await call(h, USER_CASCADE, WS_OTHER, "POST", "/gms/decisions/propose", {
      competitionId: apiId("competition", competition.id),
      decisions: [{ applicationId: apiId("application", application.id), outcome: "decline" }],
    });
    expect(decided.status).toBe(404);

    const revoked = await call(h, USER_ADMIN, WS_FUNDER, "POST", `/gms/shares/${shareId}/revoke`);
    expect(dataOf<{ access: string }>(revoked.body).access).toBe("revoked");
    const after = await call(h, USER_CASCADE, WS_OTHER, "GET", `/gms/review-assignments/${assignmentId}`);
    expect(after.status).toBe(404);
  });

  it("grants nothing on an application until the applicant consents, and nothing after expiry", async () => {
    const h = await harness();
    const { application } = await seed(h);
    const created = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares", { objectType: "application", objectId: application.id, role: "commenter", granteeWorkspaceId: WS_OTHER });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const shareId = dataOf<{ id: string; access: string }>(created.body).id;
    expect(dataOf<{ access: string }>(created.body).access).toBe("waiting");
    const closed = await call(h, USER_CASCADE, WS_OTHER, "GET", `/gms/shares/${shareId}`);
    expect(dataOf<{ access: string; record: unknown }>(closed.body).record).toBeNull();

    const asked = await call(h, USER_ADMIN, WS_FUNDER, "POST", `/gms/shares/${shareId}/consent-request`);
    expect(dataOf<{ asked: boolean }>(asked.body).asked).toBe(true);
    await call(h, USER_OFFICER, WS_APPLICANT, "POST", `/gms/shares/${shareId}/consent`);
    const open = await call(h, USER_CASCADE, WS_OTHER, "GET", `/gms/shares/${shareId}`);
    expect(dataOf<{ record: { answers: { response: { project: string } }[] } }>(open.body).record.answers[0]?.response.project).toBe("A clinic van");

    const note = await call(h, USER_CASCADE, WS_OTHER, "POST", `/gms/shares/${shareId}/comment`, { body: "A second look." });
    expect(note.status, JSON.stringify(note.body)).toBe(201);
    const threadId = dataOf<{ threadId: string }>(note.body).threadId;
    const asApplicant = await call(h, USER_OFFICER, WS_APPLICANT, "GET", `/gms/threads?subjectType=application&subjectId=${apiId("application", application.id)}`);
    expect(dataOf<{ title: string | null }[]>(asApplicant.body).some((t) => t.title === "Shared with another funder")).toBe(false);
    const asOwner = await call(h, USER_ADMIN, WS_FUNDER, "GET", `/gms/threads?subjectType=application&subjectId=${apiId("application", application.id)}`);
    expect(dataOf<{ title: string | null }[]>(asOwner.body).some((t) => t.title === "Shared with another funder")).toBe(true);
    const posted = await call(h, USER_OFFICER, WS_APPLICANT, "POST", `/gms/threads/${threadId}/messages`, { body: "Can I see this?" });
    expect(posted.status).toBe(404);

    const expired = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares", {
      objectType: "application",
      objectId: application.id,
      role: "viewer",
      granteeWorkspaceId: WS_OTHER,
      expiresAt: "2020-01-01T00:00:00.000Z",
    });
    const expiredId = dataOf<{ id: string }>(expired.body).id;
    const stale = await call(h, USER_CASCADE, WS_OTHER, "GET", `/gms/shares/${expiredId}`);
    expect(dataOf<{ access: string; record: unknown }>(stale.body).access).toBe("expired");
    expect(dataOf<{ record: unknown }>(stale.body).record).toBeNull();
  });

  it("copies a setup without applications, links awards without payments, and refers until consent", async () => {
    const h = await harness();
    const { competition, application, mine, peer } = await seed(h);
    const setup = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares", { objectType: "competition", objectId: competition.id, role: "viewer", granteeWorkspaceId: WS_OTHER });
    const shareId = dataOf<{ id: string }>(setup.body).id;
    const before = await h.repos.table("tranches").count({});
    const copied = await call(h, USER_CASCADE, WS_OTHER, "POST", `/gms/shares/${shareId}/copy`);
    expect(copied.status, JSON.stringify(copied.body)).toBe(200);
    const copy = dataOf<{ formIds: string[]; rubricIds: string[]; templateIds: string[]; applicationsCopied: number }>(copied.body);
    expect(copy.formIds.length).toBe(1);
    expect(copy.rubricIds.length).toBe(1);
    expect(copy.templateIds.length).toBe(1);
    expect(copy.applicationsCopied).toBe(0);
    expect(await h.repos.table("applications").count({ workspace_id: WS_OTHER })).toBe(0);

    const linked = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares/link-awards", { awardId: mine.id, peerAwardId: peer.id, peerWorkspaceId: WS_OTHER });
    expect(linked.status, JSON.stringify(linked.body)).toBe(201);
    expect(await h.repos.table("tranches").count({})).toBe(before);
    const peerView = await call(h, USER_CASCADE, WS_OTHER, "GET", `/gms/shares/${dataOf<{ shareId: string }>(linked.body).shareId}`);
    expect(dataOf<{ record: { title: string; status: string } | null }>(peerView.body).record?.title).toBe("Riverbend award");

    const referred = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares/refer", { applicationId: application.id, granteeWorkspaceId: WS_OTHER });
    expect(dataOf<{ access: string }>(referred.body).access).toBe("waiting");
    const hidden = await call(h, USER_CASCADE, WS_OTHER, "GET", `/gms/shares/${dataOf<{ id: string }>(referred.body).id}`);
    expect(dataOf<{ record: unknown }>(hidden.body).record).toBeNull();
  });

  it("binds an email share to the invited address and refuses an agent", async () => {
    const h = await harness();
    const { competition } = await seed(h);
    const created = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares", { objectType: "competition", objectId: competition.id, role: "viewer", granteeEmail: "ada@cascade.example" });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const token = dataOf<{ token: string }>(created.body).token;
    const mismatch = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares/accept", { token, workspaceId: WS_FUNDER });
    expect(codeOf(mismatch.body)).toBe("email_mismatch");
    const bound = await call(h, USER_CASCADE, WS_OTHER, "POST", "/gms/shares/accept", { token, workspaceId: WS_OTHER });
    expect(bound.status, JSON.stringify(bound.body)).toBe(200);
    expect(dataOf<{ access: string }>(bound.body).access).toBe("open");

    const both = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares", { objectType: "competition", objectId: competition.id, role: "viewer", granteeWorkspaceId: WS_OTHER, granteeEmail: "ada@cascade.example" });
    expect(codeOf(both.body)).toBe("share_needs_one_party");
    const reviewer = await call(h, USER_ADMIN, WS_FUNDER, "POST", "/gms/shares", { objectType: "application", objectId: "11111111-1111-4111-8111-111111111112", role: "reviewer", granteeWorkspaceId: WS_OTHER });
    expect(codeOf(reviewer.body)).toBe("reviewer_competition_only");

    const third = await call(h, USER_THIRD, WS_THIRD, "GET", "/gms/shares");
    expect(dataOf<{ shares: unknown[] }>(third.body).shares).toEqual([]);

    const agent = await clientCredentialsToken(h);
    const held = await h.request("/gms/shares", {
      method: "POST",
      headers: { Authorization: `Bearer ${agent}`, "Content-Type": "application/json", "X-GMS-Workspace": WS_FUNDER },
      body: JSON.stringify({ objectType: "competition", objectId: competition.id, role: "viewer", granteeWorkspaceId: WS_OTHER }),
    });
    expect(held.status).toBe(403);
    expect(codeOf(await held.json())).toBe("approval_required");
  });
});
