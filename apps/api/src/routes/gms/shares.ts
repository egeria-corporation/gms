// SPDX-License-Identifier: AGPL-3.0-only
// /gms/shares: one funder shares one record with another funder. The service holds the rules.
import { Hono } from "hono";
import type { AppEnv } from "../../app.ts";
import { authenticate } from "../../auth/middleware.ts";
import { created, ok } from "../../lib/errors.ts";
import { bareUuid } from "../../lib/ids.ts";
import { parse } from "../../lib/input.ts";
import * as shares from "../../services/shares.ts";
import { jsonBody, svc } from "../http.ts";

export const shareRoutes = new Hono<AppEnv>();

for (const p of ["/shares", "/shares/*"]) shareRoutes.use(p, authenticate());
const shareId = (c: { req: { param: (k: string) => string | undefined } }) => bareUuid(c.req.param("id"), "Share");

shareRoutes.get("/shares", async (c) => c.json(ok(await shares.listShares(await svc(c)))));
shareRoutes.post("/shares", async (c) => c.json(created(await shares.createShare(await svc(c), parse(shares.createShareInput, await jsonBody(c)))), 201));
shareRoutes.post("/shares/accept", async (c) => c.json(ok(await shares.acceptEmailShare(await svc(c), parse(shares.acceptShareInput, await jsonBody(c))))));
shareRoutes.post("/shares/refer", async (c) => c.json(created(await shares.referApplication(await svc(c), parse(shares.referInput, await jsonBody(c)))), 201));
shareRoutes.post("/shares/link-awards", async (c) => c.json(created(await shares.linkAwards(await svc(c), parse(shares.linkAwardsInput, await jsonBody(c)))), 201));
shareRoutes.get("/shares/:id", async (c) => c.json(ok(await shares.readShare(await svc(c), shareId(c)))));
shareRoutes.post("/shares/:id/revoke", async (c) => c.json(ok(await shares.revokeShare(await svc(c), shareId(c)))));
shareRoutes.post("/shares/:id/leave", async (c) => c.json(ok(await shares.leaveShare(await svc(c), shareId(c)))));
shareRoutes.post("/shares/:id/consent-request", async (c) => c.json(ok(await shares.requestApplicantConsent(await svc(c), shareId(c)))));
shareRoutes.post("/shares/:id/consent", async (c) => c.json(ok(await shares.grantShareConsent(await svc(c), shareId(c)))));
shareRoutes.post("/shares/:id/copy", async (c) => c.json(ok(await shares.copySetup(await svc(c), shareId(c)))));
shareRoutes.post("/shares/:id/assign-reviewer", async (c) => c.json(created(await shares.assignBorrowedReviewer(await svc(c), shareId(c), parse(shares.assignBorrowedInput, await jsonBody(c)))), 201));
shareRoutes.post("/shares/:id/comment", async (c) => c.json(created(await shares.commentOnShare(await svc(c), shareId(c), parse(shares.commentInput, await jsonBody(c)))), 201));
