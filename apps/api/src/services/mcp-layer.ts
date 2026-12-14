// SPDX-License-Identifier: AGPL-3.0-only
// The MCP ServiceLayer over the same service functions the REST routes call (build spec §10.9:
// "agents get the UI's capabilities, no more"). Each tool method builds a ServiceContext for the
// calling person and client, and every service function re-runs `authorize`. A tool whose service
// has not landed yet answers with a clear tool error instead of pretending.
import { validateResponse, type JsonObject } from "@gms/forms";
import { ServiceError, type Actor as McpActor, type Approval, type ApprovalStatus, type ApprovalStore, type ResourceKind, type ResourceReader, type ServiceLayer } from "@gms/mcp";
import { ApiError } from "../lib/errors.ts";
import { bareUuid, uuidOf } from "../lib/ids.ts";
import type { z } from "zod";
import * as applicant from "./applicant.ts";
import * as assist from "./assist.ts";
import * as apply from "./apply.ts";
import * as agreements from "./agreements.ts";
import * as analytics from "./analytics.ts";
import * as awards from "./awards.ts";
import * as awardSharing from "./award-sharing.ts";
import * as collab from "./collaboration.ts";
import * as alerts from "./connector-alerts.ts";
import * as digests from "./content-digests.ts";
import * as decisions from "./decisions.ts";
import * as directAwards from "./direct-awards.ts";
import * as competitions from "./competitions.ts";
import { makeActor, type ServiceContext } from "./context.ts";
import { assertApprovalInFundScope } from "./fund-scope.ts";
import * as drafting from "./drafting.ts";
import * as forms from "./forms.ts";
import * as gallery from "./gallery.ts";
import * as funds from "./funds.ts";
import * as summary from "./funding-summary.ts";
import * as grantees from "./grantees.ts";
import * as imports from "./imports.ts";
import * as social from "./social.ts";
import * as inbox from "./inbox.ts";
import * as obligations from "./obligations.ts";
import * as openData from "./open-data.ts";
import * as opportunities from "./opportunities.ts";
import * as outside from "./outside.ts";
import * as sendPackage from "./send-package.ts";
import * as shares from "./shares.ts";
import * as coalition from "./applicant-collaboration.ts";
import * as syndication from "./syndication.ts";
import * as org from "./organization.ts";
import * as payments from "./payments.ts";
import * as programs from "./programs.ts";
import * as pub from "./public.ts";
import * as quickSetup from "./quick-setup.ts";
import * as reportBuilder from "./report-builder.ts";
import * as requirements from "./requirements.ts";
import * as reviews from "./reviews.ts";
import * as team from "./team.ts";
import * as templates from "./templates.ts";
import * as vault from "./vault.ts";
import type { Repos, Row } from "./repos/types.ts";

export type ContextBase = Pick<ServiceContext, "repos" | "ledger" | "webhooks" | "now" | "config" | "ports">;

/** The ServiceContext for an MCP actor: role and membership scope are re-read on every call. */
export async function contextFor(base: ContextBase, actor: McpActor): Promise<ServiceContext> {
  const m = await base.repos.table("workspace_members").one({ workspace_id: actor.workspaceId, user_id: actor.userId });
  if (!m || (m.expires_at && Date.parse(m.expires_at) <= base.now().getTime())) throw new ServiceError("forbidden", "The person this token acts for no longer has access to this workspace.");
  return {
    ...base,
    actor: makeActor(actor.clientId ? "delegated" : "user", actor.userId, actor.clientId),
    workspace: { id: actor.workspaceId, kind: actor.workspaceKind, role: m.role, memberScope: (m.scope as Record<string, unknown> | null) ?? null },
    scopes: actor.scopes,
  };
}

function toServiceError(e: unknown): never {
  if (e instanceof ApiError) {
    const issues = e.details.map((x) => ({ field: x.field ?? "", message: x.detail ?? x.code }));
    const code = e.status === 404 ? "not_found" : e.status === 403 || e.status === 401 ? "forbidden" : e.status === 409 || e.status === 429 ? "conflict" : e.status === 400 || e.status === 422 || e.status === 413 ? "invalid_input" : null;
    if (code) throw new ServiceError(code, e.message, issues.length ? issues : undefined);
  }
  throw e;
}

const paged = (i: { page?: number; pageSize?: number }) => {
  const page = i.page ?? 1;
  const pageSize = i.pageSize ?? 100;
  return { page, pageSize, offset: (page - 1) * pageSize };
};
const app = (id: string) => uuidOf("application", id, "Application");
const frm = (id: string) => uuidOf("form", id, "Form");
const cmp = (id: string) => uuidOf("competition", id, "Competition");
const awd = (id: string) => uuidOf("award", id, "Award");
const agr = (id: string) => uuidOf("agreement", id, "Agreement");
const trn = (id: string) => uuidOf("tranche", id, "Tranche");
const req = (id: string) => uuidOf("requirement", id, "Requirement");
const sub = (id: string) => uuidOf("submission", id, "Submission");
const LEVELS = ["L0", "L1", "L2", "L3"];
const oa = (id: string) => bareUuid(id, "Outside application");
/** A tool's input checked with the REST route's own schema, so both surfaces accept the same thing. */
function input<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const r = schema.safeParse(value);
  if (!r.success) throw new ApiError(400, "bad_request", "The request is not valid", r.error.issues.map((x) => ({ code: "invalid_field", field: x.path.map(String).join("."), detail: x.message })));
  return r.data;
}

type Impl = { [K in keyof ServiceLayer]?: (ctx: ServiceContext, input: Parameters<ServiceLayer[K]>[1]) => Promise<unknown> };

const IMPLEMENTED: Impl = {
  // ---- funder: design (reads) ----
  listPrograms: (ctx, i) => programs.listPrograms(ctx, paged(i)),
  getProgram: (ctx, i) => programs.getProgram(ctx, i.programId),
  listFunds: (ctx) => funds.listFunds(ctx),
  listOpportunities: (ctx, i) => opportunities.listOpportunities(ctx, paged(i), { status: i.status, programId: i.programId }),
  getOpportunity: (ctx, i) => opportunities.getOpportunity(ctx, uuidOf("opportunity", i.opportunityId, "Opportunity")),
  publishOpportunity: (ctx, i) => opportunities.publishOpportunity(ctx, uuidOf("opportunity", i.opportunityId, "Opportunity")),
  getOpportunitySyndication: (ctx, i) => syndication.syndicationOf(ctx, uuidOf("opportunity", i.opportunityId, "Opportunity")),
  listCompetitions: (ctx, i) => competitions.listCompetitions(ctx, i.opportunityId ? { opportunityId: uuidOf("opportunity", i.opportunityId, "Opportunity") } : {}),
  getCompetition: (ctx, i) => competitions.getCompetition(ctx, uuidOf("competition", i.competitionId, "Competition")),
  quickSetupCompetition: (ctx, i) => quickSetup.quickSetupCompetition(ctx, uuidOf("opportunity", i.opportunityId, "Opportunity")),
  listForms: (ctx, i) => (i.library ? forms.listLibrary(ctx, paged(i)) : forms.listForms(ctx, paged(i), { purpose: i.purpose })),
  getForm: (ctx, i) => forms.getForm(ctx, frm(i.formId), i.version),

  // ---- funder: inbox ----
  listApplications: async (ctx, i) => {
    const eligibility = i.eligibility === "eligible" ? "true" : i.eligibility === "ineligible" ? "false" : i.eligibility;
    const r = await inbox.listApplications(ctx, { page: 1, pageSize: 5000, offset: 0 }, { ...(i.competitionId ? { competitionId: uuidOf("competition", i.competitionId, "Competition") } : {}), stage: i.stage, status: i.status?.join(","), eligibility, tag: i.tag, assignee: i.assignedToUserId, q: i.search });
    // "At least this level" is a floor, which the REST filter (exact level) does not express.
    const floor = i.minVerificationLevel ? LEVELS.indexOf(i.minVerificationLevel) : -1;
    const items = r.items.filter((a) => floor < 0 || LEVELS.indexOf(a.verificationLevelAtSubmit ?? "L0") >= floor);
    const p = paged(i);
    return { items: items.slice(p.offset, p.offset + p.pageSize), total: items.length, page: p.page, pageSize: p.pageSize };
  },
  getApplication: (ctx, i) => inbox.getApplicationDetail(ctx, app(i.applicationId)),
  runEligibility: (ctx, i) => inbox.rerunEligibility(ctx, app(i.applicationId)),
  advanceApplication: (ctx, i) => inbox.advanceApplication(ctx, app(i.applicationId), { toStage: i.toStage, ...(i.note ? { note: i.note } : {}) }),
  requestRevision: (ctx, i) => inbox.requestRevision(ctx, app(i.applicationId), { message: i.message, ...(i.dueAt ? { dueAt: i.dueAt } : {}) }),
  declineApplication: (ctx, i) => inbox.declineApplication(ctx, app(i.applicationId), { rationale: i.rationale, sendLetter: true }),
  tagApplication: (ctx, i) => inbox.tagApplication(ctx, app(i.applicationId), { add: i.add, remove: i.remove }),

  // ---- funder: reviews, decisions, awards, agreements ----
  listReviewAssignments: async (ctx, i) => {
    const all = await reviews.listAssignments(ctx, { ...(i.competitionId ? { competitionId: cmp(i.competitionId) } : {}), ...(i.applicationId ? { applicationId: app(i.applicationId) } : {}), stage: i.stage, reviewerUserId: i.reviewerUserId, status: i.status });
    const p = paged(i);
    return { items: all.slice(p.offset, p.offset + p.pageSize), total: all.length };
  },
  assignReviewer: (ctx, i) => reviews.createAssignment(ctx, app(i.applicationId), { stage: i.stage, reviewerUserId: i.reviewerUserId, ...(i.dueAt ? { dueAt: i.dueAt } : {}) }),
  getScores: async (ctx, i) => ({ items: await reviews.listReviews(ctx, app(i.applicationId), i.stage) }),
  rankApplications: (ctx, i) => reviews.getRanking(ctx, cmp(i.competitionId), i.stage),
  getCoiPolicy: (ctx, i) => reviews.getCoiPolicy(ctx, cmp(i.competitionId)),
  getConflictsRegister: (ctx, i) => reviews.getConflictsRegister(ctx, cmp(i.competitionId)),
  proposeDecision: (ctx, i) => decisions.proposeDecisions(ctx, cmp(i.competitionId), i.decisions.map((d) => ({ applicationUuid: app(d.applicationId), outcome: d.outcome, ...(d.amountMinor !== undefined ? { amountMinor: d.amountMinor } : {}), conditions: d.conditions, ...(d.rationale ? { rationale: d.rationale } : {}) }))),
  // Gated: this runs only after a person approved the call, as that person.
  commitDecisions: (ctx, i) => decisions.commitDecisions(ctx, cmp(i.competitionId), { decisionIds: i.decisionIds }),
  listAwards: (ctx, i) => awards.listAwards(ctx, paged(i), { status: i.status?.join(","), programId: i.programId, recipientWorkspaceId: i.recipientWorkspaceId }),
  getAward: (ctx, i) => awards.getAward(ctx, awd(i.awardId), "funder"),
  // Award sharing (v1.9.0): a read; listing, confidential and unlisted changes have no tool.
  getAwardShareKit: (ctx, i) => awardSharing.shareKit(ctx, awd(i.awardId), "funder"),
  // Gated for every agent: this runs only after a person approved the call, as that person, and the
  // service checks the input with the same schema as the REST route.
  createDirectAward: (ctx, i) => {
    const input = directAwards.directAwardInput.safeParse({ recipient: { organizationName: i.organizationName, contactEmail: i.contactEmail }, title: i.title, amount: i.amount, startDate: i.startDate, endDate: i.endDate, programId: i.programId, message: i.message });
    if (!input.success) throw new ApiError(400, "bad_request", "The request is not valid", input.error.issues.map((x) => ({ code: "invalid_field", field: x.path.map(String).join("."), detail: x.message })));
    return directAwards.createDirectAward(ctx, input.data);
  },
  createAwardFromApplication: (ctx, i) => decisions.createAwardFromApplication(ctx, app(i.applicationId), { amountMinor: i.amountMinor, currency: i.currency, startDate: i.startDate, endDate: i.endDate, conditions: i.conditions }),
  amendAward: (ctx, i) => awards.requestAmendment(ctx, awd(i.awardId), { type: i.type, request: i.request, reason: i.reason }),
  closeAward: (ctx, i) => (i.outcome === "completed" ? awards.completeAward(ctx, awd(i.awardId)) : awards.cancelAward(ctx, awd(i.awardId), { reason: i.reason?.trim() || "Cancelled" })),
  generateAgreement: (ctx, i) => agreements.createAgreement(ctx, awd(i.awardId), i.templateId ? { templateId: i.templateId } : {}),
  sendAgreement: (ctx, i) => agreements.sendAgreement(ctx, agr(i.agreementId), {}),
  getAgreementStatus: (ctx, i) => agreements.getAgreement(ctx, agr(i.agreementId)),
  // Gated: this runs only after a person approved the call, as that person.
  sendCommunication: (ctx, i) =>
    templates.sendCommunication(
      ctx,
      { templateId: i.templateId, recipients: [{}], ...(i.subjectOverride ? { subjectOverride: i.subjectOverride } : {}) },
      i.recipients.map((r) => ({ ...(r.applicationId ? { applicationUuid: app(r.applicationId) } : {}), ...(r.awardId ? { awardUuid: awd(r.awardId) } : {}), ...(r.applicantWorkspaceId ? { applicantWorkspaceId: r.applicantWorkspaceId } : {}) })),
    ),
  // A draft only: the letter is rendered for a person to read and is never sent by this tool.
  // With the assistant on, the model drafts from the template; otherwise the template is rendered as is.
  draftLetter: (ctx, i) => {
    const templateId = i.templateId ?? `builtin:${i.kind === "award" ? "award_agreement" : i.kind}`;
    if (ctx.config.assistantEnabled && ctx.ports.llm) return assist.draftLetter(ctx, { templateId, purpose: i.kind, context: i.instructions ? { instructions: i.instructions } : {} }, i.applicationId ? app(i.applicationId) : undefined);
    return templates.renderTemplate(ctx, i.templateId ?? `builtin:${i.kind === "award" ? "award_agreement" : i.kind}`, { fields: {}, ...(i.applicationId ? { applicationUuid: app(i.applicationId) } : {}), ...(i.awardId ? { awardUuid: awd(i.awardId) } : {}) });
  },
  summarizeApplication: (ctx, i) => assist.summarize(ctx, app(i.applicationId)),
  compareToRubric: async (ctx, i) => {
    const appUuid = app(i.applicationId);
    let rubricId = i.rubricId;
    if (!rubricId) {
      // Default to the rubric of the stage the application is in.
      const row = await ctx.repos.table("applications").one({ id: appUuid, workspace_id: ctx.workspace?.id ?? "" });
      const comp = row ? await ctx.repos.table("competitions").one({ id: row.competition_id }) : null;
      const stage = (Array.isArray(comp?.stages) ? (comp.stages as { key?: string; rubricId?: string }[]) : []).find((st) => st.key === row?.stage);
      rubricId = stage?.rubricId?.replace(/^rub_/, "");
    }
    if (!rubricId) throw new ServiceError("invalid_input", "This application's stage has no rubric. Name a rubricId.");
    return assist.compareToRubric(ctx, appUuid, rubricId);
  },
  adaptAnswer: (ctx, i) => assist.adaptAnswer(ctx, { answerId: i.answerId, question: i.question, limits: { ...(i.maxWords ? { maxWords: i.maxWords } : {}), ...(i.maxCharacters ? { maxCharacters: i.maxCharacters } : {}) } }),

  // ---- applicant ----
  getMyOrganization: (ctx, i) => (i.refresh ? org.refreshMyOrganization(ctx) : org.getMyOrganization(ctx)),
  getPassportReadiness: (ctx) => org.getMyReadiness(ctx),
  findCompetitions: async (ctx, i) => {
    const needle = i.search?.toLowerCase();
    // Open competitions only: an opportunity not taking applications yet has nothing to start or check.
    const all = (await applicant.discoverCompetitions(ctx)).filter((c) => c.acceptingApplications && (!needle || `${c.opportunity.title} ${c.opportunity.description}`.toLowerCase().includes(needle)) && (!i.eligibleOnly || c.eligibility?.eligible === true));
    const p = paged(i);
    return { items: all.slice(p.offset, p.offset + p.pageSize), total: all.length };
  },
  checkEligibility: async (ctx, i) => {
    const id = uuidOf("competition", i.competitionId, "Competition");
    const found = (await applicant.discoverCompetitions(ctx)).find((c) => c.competitionId === id);
    if (!found?.eligibility) throw new ServiceError("not_found", "No open competition with that id.");
    return found.eligibility;
  },
  searchOpenGrants: (ctx, i) => applicant.openGrants(ctx, "search", i),
  matchOpenGrants: (ctx, i) => applicant.openGrants(ctx, "match", i),
  createFundingAlert: (ctx, i) => applicant.openGrants(ctx, "alerts", i),
  listMyApplications: async (ctx, i) => {
    const all = (await applicant.listMyApplications(ctx)).filter((a) => !i.status?.length || (i.status as string[]).includes(a.status));
    const p = paged(i);
    return { items: all.slice(p.offset, p.offset + p.pageSize), total: all.length };
  },
  getMyApplication: (ctx, i) => apply.getApplication(ctx, app(i.applicationId)),
  startApplication: async (ctx, i) => (await apply.startApplication(ctx, { competitionId: uuidOf("competition", i.competitionId, "Competition") })).application,
  fillFormResponse: (ctx, i) => apply.putFormResponse(ctx, app(i.applicationId), frm(i.formId), { response: i.response }),
  insertAnswer: async (ctx, i) => {
    const answer = (await applicant.listAnswers(ctx)).find((a) => a.id === i.answerId);
    if (!answer) throw new ServiceError("not_found", "No such answer in the library.");
    // A dotted or slash path becomes a nested patch; the merge then marks the field as edited by this caller.
    const segments = i.field.replace(/^[#/]+/, "").split(/[/.]/).filter(Boolean);
    const patch: JsonObject = {};
    segments.reduce<JsonObject>((node, s, idx) => (idx === segments.length - 1 ? ((node[s] = answer.body), node) : ((node[s] = {}), node[s] as JsonObject)), patch);
    return apply.putFormResponse(ctx, app(i.applicationId), frm(i.formId), { response: patch });
  },
  validateApplication: async (ctx, i) => {
    const { app: row } = await apply.access(ctx, app(i.applicationId), "applications:read");
    const competition = await ctx.repos.table("competitions").one({ id: row.competition_id });
    const required = competition ? Object.keys(apply.stageForms(competition, row.stage)) : [];
    const responses = await apply.responsesOf(ctx, row.id);
    const formsOut = [];
    for (const formId of required) {
      const r = responses.find((x) => x.form_id === formId);
      const def = r ? await ctx.repos.table("forms").one({ id: formId, version: r.form_version }) : null;
      const errors = r && def ? validateResponse(forms.toDefinition(def), r.response).validationErrors : [{ field: "", message: "This form has not been started", type: "required" }];
      formsOut.push({ formId: `frm_${formId}`, status: r?.status ?? "notStarted", validationErrors: errors });
    }
    const applicantWs = await ctx.repos.table("workspaces").one({ id: row.applicant_workspace_id });
    const eligibility = applicantWs ? await apply.runRules(ctx, row.opportunity_id, applicantWs, responses) : null;
    return { ready: formsOut.every((f) => f.validationErrors.length === 0), forms: formsOut, eligibility };
  },
  submitApplication: (ctx, i) => apply.submitApplication(ctx, app(i.applicationId)),
  withdrawApplication: (ctx, i) => applicant.withdrawApplication(ctx, app(i.applicationId)),
  // ---- applicant: awards and agreements ----
  listMyAwards: (ctx, i) => awards.listMyAwards(ctx, paged(i), { status: i.status?.join(",") }),
  getMyAward: (ctx, i) => awards.getAward(ctx, awd(i.awardId), "recipient"),
  getMyAwardShareKit: (ctx, i) => awardSharing.shareKit(ctx, awd(i.awardId), "grantee"),
  // Gated and never bypassable: this runs only after the workspace's admin approved it, as that person.
  acceptAward: (ctx, i) => awards.acceptOffer(ctx, awd(i.awardId)),
  // A signature needs the signer's typed name and attestation, which no agent can supply.
  signAgreement: async () => {
    throw new ServiceError("forbidden", "Signing is a human gate: the agreement is signed by a person in the GMS web app, who types their name and confirms their authority. An agent can prepare an agreement, never sign one.");
  },
  requestAmendment: (ctx, i) => awards.requestAmendment(ctx, awd(i.awardId), { type: i.type, request: i.request, reason: i.reason }),
  listAnswers: async (ctx, i) => {
    const needle = i.search?.toLowerCase();
    const all = (await applicant.listAnswers(ctx)).filter((a) => !needle || `${a.title} ${a.body}`.toLowerCase().includes(needle));
    const p = paged(i);
    return { items: all.slice(p.offset, p.offset + p.pageSize), total: all.length };
  },
  saveAnswer: (ctx, i) => (i.answerId ? applicant.updateAnswer(ctx, i.answerId, { title: i.title, body: i.body }) : applicant.createAnswer(ctx, { key: i.key, title: i.title, body: i.body })),
  // ---- applicant: outside applications (apply anywhere), through the same services as the REST routes ----
  listOutsideApplications: async (ctx, i) => {
    const all = await outside.listOutside(ctx, { ...(i.stage?.length ? { stage: i.stage.join(",") } : {}), ...(i.search ? { q: i.search } : {}), archived: i.archived ? "true" : "false" });
    const p = paged(i);
    return { items: all.slice(p.offset, p.offset + p.pageSize), total: all.length };
  },
  getOutsideApplication: (ctx, i) => outside.getOutside(ctx, oa(i.outsideApplicationId)),
  createOutsideApplication: (ctx, i) => outside.createOutside(ctx, input(outside.createInput, i)),
  addOutsideQuestions: async (ctx, i) => {
    const id = oa(i.outsideApplicationId);
    const { questions } = await outside.parseQuestionText(ctx, id, { text: i.text, phase: i.phase });
    if (!questions.length) throw new ServiceError("invalid_input", "No questions were found in the text.", [{ field: "text", message: "No questions found" }]);
    return { questions: await outside.addQuestions(ctx, id, input(outside.questionsInput, { questions: questions.slice(0, 100) })) };
  },
  putOutsideAnswer: (ctx, i) => outside.putAnswer(ctx, bareUuid(i.questionId, "Question"), input(outside.answerInput, { body: i.body, ...(i.libraryAnswerId ? { libraryAnswerId: i.libraryAnswerId } : {}) })),
  setOutsideStage: (ctx, i) => outside.setStage(ctx, oa(i.outsideApplicationId), { to: i.to }),
  // Both gated for every agent: they run only after a person approved the call, as that person.
  recordOutsideSubmission: (ctx, i) => outside.recordSubmission(ctx, oa(i.outsideApplicationId), input(outside.submitInput, { submittedAt: i.submittedAt, method: i.method, ...(i.confirmationRef ? { confirmationRef: i.confirmationRef } : {}) })),
  recordOutsideDecision: (ctx, i) => {
    const { outsideApplicationId, ...rest } = i;
    return outside.recordDecision(ctx, oa(outsideApplicationId), input(outside.decisionInput, rest));
  },

  // ---- write faster and keep it (v1.6.0, v1.7.0), through the same services as the REST routes ----
  // Drafts save nothing: the agent (or person) saves accepted text with put_outside_answer.
  draftOutsideAnswer: (ctx, i) => drafting.draftOutsideAnswer(ctx, bareUuid(i.questionId, "Question")),
  readFunderGuidelines: (ctx, i) => drafting.parseGuidelinesText(ctx, oa(i.outsideApplicationId), i.text, i.phase),
  libraryForQuestion: (ctx, i) => drafting.librarySuggestions(ctx, bareUuid(i.questionId, "Question")),
  verifyAnswer: (ctx, i) => applicant.verifyAnswer(ctx, bareUuid(i.answerId, "Answer")),
  listVaultDocuments: (ctx, i) => vault.listVault(ctx, i.docType ? { docType: i.docType } : {}),
  useVaultDocument: (ctx, i) => vault.useFromVault(ctx, oa(i.outsideApplicationId), input(vault.useFromVaultInput, { label: i.label, documentId: i.documentId })),
  decideGoNoGo: (ctx, i) => {
    const { outsideApplicationId, ...rest } = i;
    return team.decideGoNoGo(ctx, oa(outsideApplicationId), input(team.goNoGoInput, rest));
  },
  commentOnQuestion: (ctx, i) => team.addQuestionComment(ctx, bareUuid(i.questionId, "Question"), input(team.commentInput, { body: i.body })),
  createMilestones: (ctx, i) => team.createMilestones(ctx, oa(i.outsideApplicationId), input(team.milestonesInput, { tasks: i.tasks })),
  getOutsideAward: (ctx, i) => obligations.getOutsideAward(ctx, oa(i.outsideApplicationId)),
  addObligation: (ctx, i) => {
    const { outsideApplicationId, ...rest } = i;
    return obligations.createObligation(ctx, oa(outsideApplicationId), input(obligations.obligationInput, rest));
  },
  setObligationStatus: (ctx, i) => {
    const { obligationId, ...rest } = i;
    return obligations.setObligationStatus(ctx, bareUuid(obligationId, "Obligation"), input(obligations.statusInput, rest));
  },
  // Gated for every agent: it runs only after a person approved the call, as that person.
  recordReportSubmission: (ctx, i) => obligations.submitReport(ctx, bareUuid(i.obligationId, "Obligation"), input(obligations.reportSubmitInput, { submittedAt: i.submittedAt, ...(i.confirmationRef ? { confirmationRef: i.confirmationRef } : {}) })),
  closeOutAward: (ctx, i) => obligations.closeOut(ctx, oa(i.outsideApplicationId)),
  getFundingSummary: (ctx) => summary.fundingSummary(ctx),
  // Imports (v1.7.0): agents read a check a person made; committing it is a person's (no tool).
  getImportPreview: (ctx, i) => imports.importPreview(ctx, bareUuid(i.importRunId, "Import run")),
  // Social posting (v1.9.0): agents read posts and reach; posting stays a person's (no tool).
  listSocialPosts: (ctx, i) => {
    // The funder's tool also takes an opportunity; the applicant's, an award only.
    const opp = (i as { opportunityId?: string }).opportunityId;
    return social.reachReport(ctx, opp ? { subjectType: "opportunity", subjectId: uuidOf("opportunity", opp, "Opportunity") } : i.awardId ? { subjectType: "award", subjectId: awd(i.awardId) } : {});
  },
  // Content digests (v1.9.0): agents read the preview; turning one on or off is the person's (no tool).
  getDigestPreview: (ctx, i) => digests.previewDigest(ctx, { digest: i.digest }),
  // Connected apps (v1.12.0): agents read the Slack alert settings; changing them is a person's (no tool).
  getSlackAlerts: (ctx) => alerts.getAlerts(ctx),
  alertOnNextCycle: async (ctx, i) => (await team.nextCycleAlert(ctx, oa(i.outsideApplicationId))).alert,
  // Send to the funder (C4): the package described, never emailed by an agent.
  getSendPackage: (ctx, i) => sendPackage.packageSummary(ctx, oa(i.outsideApplicationId)),

  listMessages: async (ctx, i) => {
    if (!i.applicationId) throw new ServiceError("invalid_input", "Pass applicationId: threads are listed per application.", [{ field: "applicationId", message: "Required" }]);
    const threads = await collab.listThreads(ctx, { subjectType: "application", subjectId: app(i.applicationId) });
    return { items: i.threadId ? threads.filter((t) => t.id === i.threadId) : threads };
  },
  replyToThread: (ctx, i) => collab.postMessage(ctx, i.threadId, { body: i.body }),

  // ---- funder: payments, reporting, grantees, analytics ----
  listTranches: async (ctx, i) => (await payments.listTranches(ctx, paged(i), { ...(i.awardId ? { awardId: awd(i.awardId) } : {}), ...(i.status?.length === 1 ? { status: i.status[0] } : {}) })).items.filter((t) => !i.status?.length || i.status.includes(t.status as never)),
  checkPaymentReadiness: (ctx, i) => payments.getTrancheReadiness(ctx, trn(i.trancheId)),
  // Releasing money is gated: an agent's call becomes an approval request, and the release runs
  // only when a finance person approves it, as that person. Recording an external payment is
  // refused for agents at the service.
  releaseTranche: (ctx, i) => payments.releaseTranche(ctx, trn(i.trancheId), { confirmDuplicate: i.confirmDuplicate }),
  recordExternalPayment: (ctx, i) => payments.recordExternalPayment(ctx, trn(i.trancheId), { reference: i.reference, paidAt: i.paidAt, destinationLast4: i.destinationLast4 }),
  listRequirements: async (ctx, i) => (i.awardId ? requirements.listRequirements(ctx, awd(i.awardId)) : (await requirements.listDueRequirements(ctx, paged(i), { status: i.status?.length === 1 ? i.status[0] : undefined })).items),
  reviewSubmission: (ctx, i) => requirements.getSubmission(ctx, sub(i.submissionId)),
  acceptSubmission: (ctx, i) => requirements.acceptSubmission(ctx, sub(i.submissionId), i.note ? { note: i.note } : {}),
  returnSubmission: (ctx, i) => requirements.returnSubmission(ctx, sub(i.submissionId), { note: i.note }),
  sendReminders: async (ctx, i) => {
    const results = [];
    for (const id of i.requirementIds) results.push({ requirementId: id, ...(await requirements.remindNow(ctx, req(id)).catch((e: unknown) => ({ sent: false, reason: e instanceof ApiError ? e.message : "The reminder could not be sent" }))) });
    return { sent: results.filter((r) => r.sent).length, results };
  },
  listGrantees: async (ctx, i) => (await grantees.listGrantees(ctx, paged(i), { q: i.search, tag: i.tag })).items.filter((g) => i.hasPendingChange === undefined || g.pendingChanges > 0 === i.hasPendingChange),
  getGrantee: (ctx, i) => grantees.getGrantee(ctx, i.applicantWorkspaceId),
  getPassportStatus: async (ctx, i) => {
    const g = await grantees.getGrantee(ctx, i.applicantWorkspaceId);
    return { workspaceId: g.workspaceId, name: g.name, passportOrgId: g.passportOrgId, verificationLevel: g.verificationLevel, verification: g.verification, payeeStatus: g.payeeStatus, lastSyncedAt: g.lastSyncedAt };
  },
  listPendingOrgChanges: async (ctx, i) => {
    const all = (await grantees.listOrgChanges(ctx, paged(i), { status: "pending" })).items;
    return i.applicantWorkspaceId ? all.filter((c) => c.grantee?.workspaceId === i.applicantWorkspaceId) : all;
  },
  acceptOrgChange: (ctx, i) => grantees.acceptOrgChange(ctx, i.changeId),
  portfolioSummary: (ctx, i) => analytics.portfolio(ctx, i.fiscalYear === undefined ? {} : { fiscalYear: i.fiscalYear }),
  cycleMetrics: (ctx, i) => analytics.cycleMetrics(ctx, cmp(i.competitionId)),
  export990pfGrantList: async (ctx, i) => {
    const out = await analytics.grantList990pf(ctx, i.taxYear);
    return i.format === "json" ? { year: out.year, items: out.items, totals: out.totals } : { year: out.year, csv: out.csv, totals: out.totals };
  },
  // Open data: the export summary without the per-award list.
  openDataSummary: async (ctx, i) => {
    const { awards: _awards, awardsShown: _shown, ...counts } = await openData.openDataSummary(ctx, openData.rangeOf({ year: i.year, from: i.from, to: i.to }));
    return counts;
  },
  // The report builder: read only, through the same service and authorization as the REST routes.
  listReportViews: (ctx) => reportBuilder.listViews(ctx),
  runReportView: (ctx, i) => reportBuilder.runView(ctx, i.viewId),

  // ---- applicant: reports ----
  listMyRequirements: async (ctx, i) => (await requirements.listMyRequirements(ctx)).filter((r) => (!i.awardId || r.awardId === `awd_${awd(i.awardId)}`) && (!i.status?.length || i.status.includes(r.status as never))),
  draftSubmission: async (ctx, i) => {
    const started = await requirements.startSubmission(ctx, req(i.requirementId));
    const formId = i.formId ? frm(i.formId) : started.formResponses[0]?.formId.replace(/^frm_/, "");
    if (i.response && formId) await requirements.putSubmissionForm(ctx, sub(started.id), formId, { response: i.response });
    return requirements.getSubmission(ctx, sub(started.id));
  },
  submitRequirement: async (ctx, i) => requirements.submitSubmission(ctx, sub((await requirements.startSubmission(ctx, req(i.requirementId))).id)),
  shareSubmissionWithFunder: (ctx, i) => requirements.shareSubmission(ctx, sub(i.submissionId), { funderWorkspaceId: i.funderWorkspaceId, ...(i.fields ? { fields: i.fields } : {}) }),
  // ---- funder: the template gallery (reads only) ----
  searchGallery: (ctx, i) => gallery.searchGalleryAsMember(ctx, { ...(i.kind ? { kind: i.kind } : {}), ...(i.tag ? { tag: i.tag } : {}), ...(i.q ? { q: i.q } : {}) }, paged(i)),
  getGalleryItem: (ctx, i) => gallery.getGalleryItemAsMember(ctx, i.slug),
  listShares: (ctx) => shares.listShares(ctx),
  createShare: (ctx, i) => shares.createShare(ctx, input(shares.createShareInput, i)),
  revokeShare: (ctx, i) => shares.revokeShare(ctx, bareUuid(i.shareId, "Share")),
  requestApplicantConsentForShare: (ctx, i) => shares.requestApplicantConsent(ctx, bareUuid(i.shareId, "Share")),
  referApplication: (ctx, i) => shares.referApplication(ctx, input(shares.referInput, i)),
  listApplicationCollaborators: (ctx, i) => coalition.getCoalition(ctx, app(i.applicationId)),
  inviteApplicationCollaborator: (ctx, i) => coalition.inviteCollaborator(ctx, app(i.applicationId), input(coalition.inviteCollaboratorInput, { granteeWorkspaceId: i.granteeWorkspaceId, role: i.role })),
  addApplicationPartner: (ctx, i) => coalition.addPartner(ctx, app(i.applicationId), input(coalition.partnerInput, { role: i.role, partnerWorkspaceId: i.partnerWorkspaceId, name: i.name, email: i.email, budgetShareMinor: i.budgetShareMinor })),
  confirmPartnership: (ctx, i) => coalition.confirmPartnership(ctx, app(i.applicationId), bareUuid(i.partnerId, "Partner"), input(coalition.confirmInput, { accept: i.accept })),
  setFiscalSponsor: (ctx, i) => coalition.setFiscalSponsor(ctx, app(i.applicationId), input(coalition.sponsorInput, { sponsorWorkspaceId: i.sponsorWorkspaceId, name: i.name, description: i.description, contactEmail: i.contactEmail })),
  approveAsSponsor: (ctx, i) => coalition.approveAsSponsor(ctx, app(i.applicationId)),
  sendSharedReport: (ctx, i) => requirements.sendSharedReport(ctx, sub(i.submissionId), input(requirements.sharedReportInput, { targets: i.targets.map((t: { requirementId: string; addendum?: Record<string, unknown> }) => ({ requirementId: req(t.requirementId), ...(t.addendum ? { addendum: t.addendum } : {}) })) })),
};

export const IMPLEMENTED_SERVICES: readonly string[] = Object.keys(IMPLEMENTED);

/** The ServiceLayer the dispatcher calls. Unimplemented methods exist and say so. */
export function createServiceLayer(base: ContextBase): ServiceLayer {
  return new Proxy({} as ServiceLayer, {
    get(_target, method: string) {
      return async (actor: McpActor, input: unknown) => {
        const fn = (IMPLEMENTED as Record<string, ((ctx: ServiceContext, input: never) => Promise<unknown>) | undefined>)[method];
        if (!fn) throw new ServiceError("conflict", "This tool is not available on this server yet. It arrives with a later release; nothing was changed.");
        try {
          return await fn(await contextFor(base, actor), input as never);
        } catch (e) {
          return toServiceError(e);
        }
      };
    },
  });
}

/** `gms://…` resources, read through the same services (so the same visibility rules apply). */
export function createResourceReader(base: ContextBase): ResourceReader {
  return {
    async read(actor, kind: ResourceKind, id) {
      try {
        const ctx = await contextFor(base, actor);
        const bare = (k: "opportunity" | "competition" | "form" | "application") => {
          try {
            return uuidOf(k, id, k);
          } catch {
            return /^[0-9a-f-]{36}$/i.test(id) ? id.toLowerCase() : null;
          }
        };
        if (kind === "application") {
          const uuid = bare("application");
          return uuid ? await apply.getApplication(ctx, uuid) : null;
        }
        if (kind === "org") return actor.workspaceKind === "applicant" ? (await org.getMyOrganization(ctx)).organization : null;
        const viewer = { workspaceId: actor.workspaceId, canReadDrafts: { opportunities: actor.scopes.includes("opportunities:read"), competitions: actor.scopes.includes("competitions:read"), forms: actor.scopes.includes("forms:read") } };
        if (kind === "opportunity") return bare("opportunity") ? await pub.cgGetOpportunity(ctx, bare("opportunity")!, viewer) : null;
        if (kind === "competition") return bare("competition") ? await pub.cgGetCompetition(ctx, bare("competition")!, viewer) : null;
        if (kind === "form") return bare("form") ? await pub.cgGetForm(ctx, bare("form")!, undefined, viewer) : null;
        return null;
      } catch (e) {
        if (e instanceof ApiError && (e.status === 404 || e.status === 403)) return null;
        throw e;
      }
    },
  };
}

// ------------------------------------------------------------------------------------ approvals

const APPROVAL_PREFIX = "apr_";
export const approvalUuid = (id: string): string | null => {
  const raw = id.startsWith(APPROVAL_PREFIX) ? id.slice(APPROVAL_PREFIX.length) : id;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw) ? raw.toLowerCase() : null;
};
const requestedByString = (r: Approval["requestedBy"]) => (r.clientId ? `user:${r.userId}/client:${r.clientId}` : `user:${r.userId}`);
function parseRequestedBy(s: string): Approval["requestedBy"] {
  const m = /^user:([^/]+)(?:\/client:(.+))?$/.exec(s);
  return m ? { userId: m[1]!, clientId: m[2] ?? null } : { userId: "", clientId: s.replace(/^client:/, "") };
}

export function approvalFromRow(r: Row<"approvals">): Approval {
  return {
    id: `${APPROVAL_PREFIX}${r.id}`,
    workspaceId: r.workspace_id,
    side: r.side as Approval["side"],
    tool: r.tool,
    input: r.input,
    requestedBy: parseRequestedBy(r.requested_by),
    status: r.status as ApprovalStatus,
    createdAt: r.created_at,
    ...(r.decided_by ? { decidedBy: r.decided_by } : {}),
    ...(r.decided_at ? { decidedAt: r.decided_at } : {}),
    ...(r.decision_note ? { note: r.decision_note } : {}),
    ...(r.result !== null ? { result: r.result } : {}),
    ...(r.error ? { error: r.error } : {}),
  };
}

/** Approvals in the `approvals` table. `transition` is a compare-and-set on `status`, so a gated call runs once. */
export class RepoApprovalStore implements ApprovalStore {
  constructor(private readonly repos: Repos) {}

  async create(a: Approval): Promise<void> {
    // A fund advisor's agent files requests about its funds' records only (services/fund-scope.ts).
    await assertApprovalInFundScope(this.repos, a);
    const id = approvalUuid(a.id);
    if (!id) throw new Error("Approval ids are apr_<uuid>");
    const input = a.input as Record<string, unknown> | null;
    const subject = typeof input?.applicationId === "string" ? { type: "application", id: approvalUuid(input.applicationId.replace(/^app_/, "")) } : null;
    await this.repos.table("approvals").insert({
      id,
      workspace_id: a.workspaceId,
      side: a.side,
      tool: a.tool,
      input: a.input as Row<"approvals">["input"],
      summary: a.tool.replace(/_/g, " "),
      requested_by: requestedByString(a.requestedBy),
      status: "pending",
      ...(subject?.id ? { subject_type: subject.type, subject_id: subject.id } : {}),
    });
  }

  async get(id: string): Promise<Approval | null> {
    const uuid = approvalUuid(id);
    const row = uuid ? await this.repos.table("approvals").one({ id: uuid }) : null;
    return row ? approvalFromRow(row) : null;
  }

  async transition(id: string, from: ApprovalStatus, patch: Partial<Approval> & { status: ApprovalStatus }): Promise<boolean> {
    const uuid = approvalUuid(id);
    if (!uuid) return false;
    const rows = await this.repos.table("approvals").update(
      { id: uuid, status: from },
      {
        status: patch.status,
        ...(patch.decidedBy !== undefined ? { decided_by: patch.decidedBy } : {}),
        ...(patch.decidedAt !== undefined ? { decided_at: patch.decidedAt } : {}),
        ...(patch.note !== undefined ? { decision_note: patch.note } : {}),
        ...(patch.result !== undefined ? { result: (patch.result ?? null) as Row<"approvals">["result"] } : {}),
        ...(patch.error !== undefined ? { error: patch.error.slice(0, 500) } : {}),
      },
    );
    return rows.length > 0;
  }
}
