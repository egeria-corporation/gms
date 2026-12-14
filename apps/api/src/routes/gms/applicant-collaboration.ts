// SPDX-License-Identifier: AGPL-3.0-only
// Applicant collaboration: co-writing, partners, a fiscal sponsor, and a copy of a shared answer
// or document. Authorization runs before the body is read.
import { Hono } from "hono";
import type { AppEnv } from "../../app.ts";
import { authenticate } from "../../auth/middleware.ts";
import { created, ok } from "../../lib/errors.ts";
import { bareUuid } from "../../lib/ids.ts";
import { parse } from "../../lib/input.ts";
import * as coalition from "../../services/applicant-collaboration.ts";
import * as requirements from "../../services/requirements.ts";
import { authorize } from "../../services/context.ts";
import { jsonBody, svc } from "../http.ts";

export const applicantCollaborationRoutes = new Hono<AppEnv>();

for (const p of [
  "/applications/:id/coalition",
  "/applications/:id/collaborators",
  "/applications/:id/partners",
  "/applications/:id/partners/:partnerId/confirm",
  "/applications/:id/sponsor",
  "/applications/:id/sponsor/approve",
  "/submissions/:id/share-report",
  "/library/copies",
])
  applicantCollaborationRoutes.use(p, authenticate());

const idOf = (c: { req: { param: (k: string) => string | undefined } }, what: string) => bareUuid(c.req.param("id"), what);

applicantCollaborationRoutes.get("/applications/:id/coalition", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "applications:read" });
  return c.json(ok(await coalition.getCoalition(ctx, idOf(c, "Application"))));
});

applicantCollaborationRoutes.post("/applications/:id/collaborators", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin", "editor"] });
  return c.json(created(await coalition.inviteCollaborator(ctx, idOf(c, "Application"), parse(coalition.inviteCollaboratorInput, await jsonBody(c)))), 201);
});

applicantCollaborationRoutes.post("/applications/:id/partners", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin", "editor"] });
  return c.json(created(await coalition.addPartner(ctx, idOf(c, "Application"), parse(coalition.partnerInput, await jsonBody(c)))), 201);
});

applicantCollaborationRoutes.post("/applications/:id/partners/:partnerId/confirm", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin", "editor"] });
  const partnerId = bareUuid(c.req.param("partnerId"), "Partner");
  return c.json(ok(await coalition.confirmPartnership(ctx, idOf(c, "Application"), partnerId, parse(coalition.confirmInput, await jsonBody(c)))));
});

applicantCollaborationRoutes.post("/applications/:id/sponsor", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin", "editor"] });
  return c.json(created(await coalition.setFiscalSponsor(ctx, idOf(c, "Application"), parse(coalition.sponsorInput, await jsonBody(c)))), 201);
});

applicantCollaborationRoutes.post("/applications/:id/sponsor/approve", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "applications:write", kind: "applicant", roles: ["admin"] });
  return c.json(ok(await coalition.approveAsSponsor(ctx, idOf(c, "Application"))));
});

applicantCollaborationRoutes.post("/submissions/:id/share-report", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "requirements:write", kind: "applicant", roles: ["admin", "editor"] });
  return c.json(created(await requirements.sendSharedReport(ctx, idOf(c, "Submission"), parse(requirements.sharedReportInput, await jsonBody(c)))), 201);
});

applicantCollaborationRoutes.post("/library/copies", async (c) => {
  const ctx = await svc(c);
  await authorize(ctx, { scope: "library:write", kind: "applicant", roles: ["admin", "editor"] });
  return c.json(created(await coalition.copySharedRecord(ctx, parse(coalition.copyInput, await jsonBody(c)))), 201);
});
