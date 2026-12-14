// SPDX-License-Identifier: AGPL-3.0-only
// A private call is absent from every public and protocol read. An invited organization can
// accept, start, and submit. An unlisted call stays out of lists and still opens by id and by link.
import { describe, expect, it } from "vitest";
import { USER_ADMIN, USER_AUDITOR, USER_OFFICER, WS_APPLICANT, WS_FUNDER, WS_OTHER, bearer, harness, type Harness } from "./helpers.ts";

const json = (headers: Record<string, string>, body: unknown, method = "POST"): RequestInit => ({
  method,
  headers: { ...headers, "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
const data = async <T>(res: Response): Promise<T> => ((await res.json()) as { data: T }).data;
const code = async (res: Response) => ((await res.json()) as { errors?: { code: string }[] }).errors?.[0]?.code;

const OPP = {
  description: "Grants for organizations the foundation already knows.",
  funding: { minAwardAmount: { amount: "10000.00", currency: "USD" }, maxAwardAmount: { amount: "50000.00", currency: "USD" } },
  keyDates: { closeDate: { name: "Deadline", eventType: "singleDate", date: "2027-09-30" } },
};

async function session(h: Harness, userId: string, workspaceId: string) {
  return { ...bearer(await h.session(userId)).headers, "X-GMS-Workspace": workspaceId };
}

describe("private access", () => {
  it("hides a private call, keeps an unlisted call on its link, and lets an invited organization apply", async () => {
    const h = await harness();
    const officer = await session(h, USER_OFFICER, WS_FUNDER);
    const admin = await session(h, USER_ADMIN, WS_FUNDER);
    const applicant = await session(h, USER_ADMIN, WS_APPLICANT);
    await h.repos.table("workspace_members").insert({ workspace_id: WS_APPLICANT, user_id: USER_ADMIN, role: "admin" });
    const strangerId = "44444444-4444-4444-8444-444444444444";
    await h.repos.table("workspaces").insert({ id: strangerId, kind: "applicant", handle: "stranger-org", display_name: "Stranger Org" });
    await h.repos.table("workspace_members").insert({ workspace_id: strangerId, user_id: USER_AUDITOR, role: "admin" });
    const stranger = await session(h, USER_AUDITOR, strangerId);

    const call = async (who: Record<string, string>, method: string, path: string, body?: unknown) => {
      const res = await h.request(path, body === undefined ? { method, headers: who } : json(who, body, method));
      if (res.status >= 300) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`);
      return data<{ id: string; slug: string; visibility?: string }>(res);
    };

    const program = await call(officer, "POST", "/gms/programs", { name: "Valley partners" });
    const created = await call(officer, "POST", "/gms/opportunities", { ...OPP, title: "Valley partners call", slug: "valley-partners", programId: program.id });
    await call(officer, "POST", `/gms/opportunities/${created.id}/publish`, { status: "open" });
    const oppUuid = created.id.replace(/^opp_/, "");

    const tooOpen = await h.request(`/gms/opportunities/${created.id}`, json(officer, { visibility: "private", applyAccess: "open" }, "PATCH"));
    expect(tooOpen.status).toBe(422);
    expect(await code(tooOpen)).toBe("private_needs_invited");

    const hidden = await call(officer, "PATCH", `/gms/opportunities/${created.id}`, { visibility: "private", applyAccess: "invited" });
    expect(hidden.visibility).toBe("private");

    const comp = await h.repos.table("competitions").insert({
      workspace_id: WS_FUNDER,
      opportunity_id: oppUuid,
      title: "Valley partners call",
      status: "open",
      stages: [{ key: "application", label: "Application", forms: {}, entryFrom: [] }],
    });

    const unlisted = await h.repos.table("opportunities").insert({
      workspace_id: WS_FUNDER,
      program_id: program.id,
      slug: "quiet-link",
      title: "Quiet link call",
      description: "Shared by link only.",
      status: "open",
      published_at: "2027-04-01T00:00:00.000Z",
      visibility: "public",
      publish: { publicPage: false, openGrantsIndex: true, sitemap: true, feeds: true },
    });

    const absent = async (path: string, init?: RequestInit) => {
      const res = await h.request(path, init ?? { headers: { Accept: "application/json" } });
      const text = await res.text();
      expect(res.status, `${path} ${text}`).toBe(404);
      expect(text).not.toContain("Valley partners");
    };
    await absent(`/common-grants/opportunities/${oppUuid}`);
    await absent(`/common-grants/competitions/${comp.id}`);
    await absent("/gms/public/funders/riverbend/opportunities/valley-partners");
    await absent("/gms/public/embed/funders/riverbend/opportunities/valley-partners");
    await h.repos.table("workspace_members").insert({ workspace_id: WS_OTHER, user_id: USER_AUDITOR, role: "admin" });
    const other = await session(h, USER_AUDITOR, WS_OTHER);
    await absent(`/common-grants/opportunities/${oppUuid}`, { headers: other });
    await absent(`/common-grants/opportunities/${oppUuid}`, { headers: stranger });

    for (const path of ["/gms/public/funders/riverbend", "/sitemap.xml", "/gms/public/feeds/opportunities.json", "/gms/public/feeds/opengrants.json"]) {
      const body = await (await h.request(path)).text();
      expect(body, path).not.toContain("valley-partners");
      expect(body, path).not.toContain("Valley partners call");
    }
    const search = await (await h.request("/common-grants/opportunities/search", json({}, {}))).text();
    expect(search).not.toContain("Valley partners call");
    expect(search).not.toContain("Quiet link call");
    const discover = await (await h.request("/gms/discover/competitions", { headers: applicant })).text();
    expect(discover).not.toContain("Valley partners call");
    const exported = await (await h.request("/gms/open-data/commongrants.json", { headers: officer })).text();
    expect(exported).not.toContain("Valley partners call");

    expect((await h.request(`/common-grants/opportunities/${unlisted.id}`)).status).toBe(200);
    const quietPage = await h.request("/gms/public/funders/riverbend/opportunities/quiet-link");
    expect(quietPage.status).toBe(200);
    expect(await quietPage.text()).toContain("Quiet link call");
    expect((await h.request("/gms/public/embed/funders/riverbend/opportunities/quiet-link")).status).toBe(200);

    const staff = await h.request(`/common-grants/opportunities/${oppUuid}`, { headers: officer });
    expect(staff.status).toBe(200);

    const before = await h.request("/common-grants/applications/start", json(stranger, { competitionId: comp.id }));
    expect(before.status).toBe(404);

    const invited = await h.request(`/gms/competitions/cmp_${comp.id}/invitations`, json(officer, { email: "person@riverbendcf.example", organizationName: "Alder Creek Family Services" }));
    expect(invited.status).toBe(201);
    const mail = h.mailer.sent.at(-1)!;
    const token = /token=([^&\s]+)/.exec(mail.text)?.[1];
    expect(token?.startsWith("gms_cvi_")).toBe(true);

    const mine = await data<{ items: { callTitle: string }[] }>(await h.request("/gms/my/invitations", { headers: applicant }));
    expect(mine.items.map((i) => i.callTitle)).toContain("Valley partners call");

    const accepted = await h.request("/gms/my/invitations/accept", json(applicant, { token, workspaceId: WS_APPLICANT }));
    expect(accepted.status).toBe(200);
    expect((await data<{ status: string }>(accepted)).status).toBe("accepted");

    const started = await h.request("/common-grants/applications/start", json(applicant, { competitionId: comp.id }));
    expect(started.status).toBe(201);
    const application = await data<{ id: string }>(started);
    const submitted = await h.request(`/common-grants/applications/${application.id}/submit`, json(applicant, {}, "PUT"));
    expect(submitted.status).toBe(200);

    const stillOut = await h.request("/common-grants/applications/start", json(stranger, { competitionId: comp.id }));
    expect(stillOut.status).toBe(404);

    const listed = await data<{ items: { email: string | null; status: string }[] }>(await h.request(`/gms/competitions/cmp_${comp.id}/invitations`, { headers: officer }));
    expect(listed.items).toEqual([expect.objectContaining({ status: "accepted" })]);
    expect(JSON.stringify(listed)).not.toContain("person@riverbendcf.example");

    const fund = "f0000000-0000-4000-8000-0000000000aa";
    const otherFund = "f0000000-0000-4000-8000-0000000000bb";
    await h.repos.table("funds").insert({ id: fund, workspace_id: WS_FUNDER, name: "Valley fund", slug: "valley-fund" });
    await h.repos.table("funds").insert({ id: otherFund, workspace_id: WS_FUNDER, name: "Other fund", slug: "other-fund" });
    await h.repos.table("programs").update({ id: program.id }, { fund_id: fund });
    const advisorId = "abababab-abab-4aba-8aba-abababababab";
    await h.repos.table("workspace_members").insert({ workspace_id: WS_FUNDER, user_id: advisorId, role: "program_officer", scope: { fundIds: [otherFund] } });
    const outsider = await session(h, advisorId, WS_FUNDER);
    expect((await h.request(`/gms/competitions/cmp_${comp.id}/invitations`, { headers: outsider })).status).toBe(404);
    await h.repos.table("workspace_members").update({ workspace_id: WS_FUNDER, user_id: advisorId }, { scope: { fundIds: [fund] } });
    expect((await h.request(`/gms/competitions/cmp_${comp.id}/invitations`, { headers: outsider })).status).toBe(200);

    const publicCall = await call(officer, "POST", "/gms/opportunities", { ...OPP, title: "Open valley call", slug: "open-valley", programId: program.id });
    await call(officer, "POST", `/gms/opportunities/${publicCall.id}/publish`, { status: "open" });
    const above = await h.request(`/gms/opportunities/${publicCall.id}`, json(officer, { visibility: "public" }, "PATCH"));
    expect(above.status).toBe(200);
    const lowered = await h.request(`/gms/programs/${program.id}`, json(admin, { visibility: "private" }, "PATCH"));
    expect(lowered.status).toBe(200);
    const after = await data<{ visibility: string; applyAccess: string }>(await h.request(`/gms/opportunities/${publicCall.id}`, { headers: officer }));
    expect(after).toMatchObject({ visibility: "private", applyAccess: "invited" });
    const ledger = await h.ledger.list({ workspaceId: WS_FUNDER, subjectType: "opportunity" });
    expect(ledger.map((e) => e.eventType)).toContain("opportunity.visibility_lowered");
  });

  it("refuses a second application when the call allows one per opportunity", async () => {
    const h = await harness();
    const officer = await session(h, USER_OFFICER, WS_FUNDER);
    const applicant = await session(h, USER_ADMIN, WS_APPLICANT);
    await h.repos.table("workspace_members").insert({ workspace_id: WS_APPLICANT, user_id: USER_ADMIN, role: "admin" });
    const program = await data<{ id: string }>(await h.request("/gms/programs", json(officer, { name: "One each" })));
    const created = await data<{ id: string }>(await h.request("/gms/opportunities", json(officer, { ...OPP, title: "One each call", slug: "one-each", programId: program.id, applicationLimit: "per_opportunity" })));
    await h.request(`/gms/opportunities/${created.id}/publish`, json(officer, { status: "open" }));
    const oppId = created.id.replace(/^opp_/, "");
    const first = await h.repos.table("competitions").insert({ workspace_id: WS_FUNDER, opportunity_id: oppId, title: "Round one", status: "open" });
    const second = await h.repos.table("competitions").insert({ workspace_id: WS_FUNDER, opportunity_id: oppId, title: "Round two", status: "open" });
    expect((await h.request("/common-grants/applications/start", json(applicant, { competitionId: first.id }))).status).toBe(201);
    const again = await h.request("/common-grants/applications/start", json(applicant, { competitionId: second.id }));
    expect(again.status).toBe(409);
    const body = await again.text();
    expect(body).toContain("application_limit_reached");
    expect(body).toMatch(/app_/);
  });
});
