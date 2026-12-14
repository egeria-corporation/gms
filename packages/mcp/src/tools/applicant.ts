// SPDX-License-Identifier: AGPL-3.0-only
// Applicant-side tools (build spec §10.9).
import { z } from "zod";
import {
  amendmentType,
  agreementId,
  applicationId,
  applicationStatus,
  awardId,
  awardStatus,
  competitionId,
  formId,
  isoDate,
  jsonObject,
  paging,
  requirementId,
  requirementStatus,
  submissionId,
  tool,
  uuid,
} from "./shared.ts";

const answerId = uuid("Answer library entry id");
const outsideApplicationId = uuid("Outside application id");
const outsideStage = z.enum(["prospect", "deciding", "loi", "invited", "drafting", "submitted", "awarded", "declined", "withdrawn", "not_pursuing"]);
const decimalMoney = z.object({ amount: z.string().regex(/^\d{1,13}(\.\d{1,3})?$/).describe("Decimal amount, e.g. 25000.00"), currency: z.string().regex(/^[A-Z]{3}$/).default("USD") }).describe("The applicant's own record of an amount; no money moves");
const threadId = uuid("Thread id");
const documentRef = z
  .union([z.object({ documentId: uuid("GMS document id") }), z.object({ passportDocumentId: z.string().min(1).describe("Reference into the Passport locker; nothing is copied") })])
  .describe("An uploaded document or a Passport locker reference");
const searchContext = { query: z.string().max(300).optional(), region: z.string().max(60).optional(), focusAreas: z.array(z.string().max(80)).max(20).optional(), ...paging };

export const APPLICANT_TOOLS = {
  get_my_organization: tool("getMyOrganization", "org:read", "Get the workspace's organization as cached from Passport (CommonGrants OrganizationBase).", z.object({ refresh: z.boolean().default(false) })),
  get_passport_readiness: tool("getPassportReadiness", "org:read", "Get the organization's Passport level and readiness: identity, documents, payee (bank name and last4 only).", z.object({})),

  find_competitions: tool("findCompetitions", "discovery", "Find competitions open on the GMS, each with an eligibility preview for this organization.", z.object({ search: z.string().max(200).optional(), eligibleOnly: z.boolean().default(false), ...paging })),
  check_eligibility: tool("checkEligibility", "discovery", "Dry-run a competition's eligibility rules against this organization, with an explanation per rule.", z.object({ competitionId })),
  search_opengrants: tool("searchOpenGrants", "discovery", "Search the OpenGrants index for grants and funders.", z.object({ kind: z.enum(["grants", "funders"]).default("grants"), ...searchContext })),
  match_opengrants: tool("matchOpenGrants", "discovery", "Match this organization's profile against the OpenGrants index.", z.object({ limit: z.number().int().min(1).max(50).default(20) })),
  create_funding_alert: tool("createFundingAlert", "discovery", "Create an OpenGrants funding alert for a saved search.", z.object({ name: z.string().min(1).max(120), query: z.string().max(300), frequency: z.enum(["daily", "weekly"]).default("weekly") })),

  list_applications: tool("listMyApplications", "applications:read", "List this workspace's applications across funders.", z.object({ status: z.array(applicationStatus).optional(), ...paging })),
  get_application: tool("getMyApplication", "applications:read", "Get one application: forms, responses with provenance, validation errors and status.", z.object({ applicationId })),
  start_application: tool("startApplication", "applications:write", "Start an application to a competition. Fields mapped from Passport arrive prefilled and marked.", z.object({ competitionId })),
  fill_form_response: tool("fillFormResponse", "applications:write", "Merge values into a form response. Validation errors are returned, not fatal until submit. Values are marked as entered by this agent.", z.object({ applicationId, formId, response: jsonObject.describe("Partial response; merged into the stored one") })),
  attach_document: tool("attachDocument", "applications:write", "Attach a document to a file field of a form response.", z.object({ applicationId, formId, field: z.string().min(1).describe("Field path of a fileRef field"), document: documentRef })),
  insert_answer: tool("insertAnswer", "applications:write", "Insert an answer-library entry into a field. Provenance is recorded as library.", z.object({ applicationId, formId, field: z.string().min(1), answerId })),
  validate_application: tool("validateApplication", "applications:read", "Validate every required form of the current stage and dry-run eligibility, without submitting.", z.object({ applicationId })),
  submit_application: tool("submitApplication", "applications:submit", "Submit an application: validates, runs eligibility, stamps the Passport level and attestation, locks responses.", z.object({ applicationId }), { gated: true }),
  withdraw_application: tool("withdrawApplication", "applications:write", "Withdraw an application that has not reached a decision.", z.object({ applicationId, reason: z.string().max(2000).optional() })),

  list_awards: tool("listMyAwards", "awards:read", "List awards made to this workspace.", z.object({ status: z.array(awardStatus).optional(), ...paging })),
  get_award: tool("getMyAward", "awards:read", "Get one award with its payment schedule and requirements.", z.object({ awardId })),
  get_award_share_kit: tool("getMyAwardShareKit", "awards:read", "Get the share kit for an award on the public grants-awarded page: three ready-to-edit posts (LinkedIn, short, newsletter), the award page link, the card image, the 1080 × 1350 portrait card and its public address, the carousel PDF (6 to 10 slides, each with its alt text), a press release to edit, the federal share statement when the funder entered both numbers, and the “Funded by” badge snippet, from public fields only. Null when the award is not public (confidential, unlisted, not accepted, or the funder does not list awards). Nothing is posted by this tool; marking an award confidential or unlisted, and listing awards, are a person's, in the GMS.", z.object({ awardId })),
  accept_award: tool("acceptAward", "awards:write", "Accept an award offer. Always requires a person.", z.object({ awardId }), { gated: true }),
  sign_agreement: tool("signAgreement", "agreements:write", "Sign a grant agreement. Always requires a person: the signature records their typed name, time, IP and the document hash.", z.object({ agreementId }), { gated: true }),
  request_amendment: tool("requestAmendment", "awards:write", "Request an amendment to an award.", z.object({ awardId, type: amendmentType, request: jsonObject, reason: z.string().min(1).max(5000) })),

  list_requirements: tool("listMyRequirements", "requirements:read", "List what this workspace owes funders: reports, documents, milestones.", z.object({ awardId: awardId.optional(), status: z.array(requirementStatus).optional(), ...paging })),
  draft_submission: tool("draftSubmission", "requirements:write", "Create or update the draft submission for a requirement. Prefills from the application, the prior report and Passport.", z.object({ requirementId, formId: formId.optional(), response: jsonObject.optional().describe("Partial response; merged into the draft") })),
  submit_requirement: tool("submitRequirement", "requirements:write", "Submit the draft submission for a requirement.", z.object({ requirementId })),
  share_submission_with_funder: tool("shareSubmissionWithFunder", "requirements:write", "Share an accepted submission with another funder workspace. Records a consent.", z.object({ submissionId, funderWorkspaceId: uuid("Target funder workspace id"), fields: z.array(z.string()).optional().describe("Field paths to share; all when omitted"), includeAttachments: z.boolean().default(false) })),

  list_answers: tool("listAnswers", "library:read", "List the answer library.", z.object({ search: z.string().max(200).optional(), ...paging })),
  save_answer: tool("saveAnswer", "library:write", "Save a new answer, or a new version of an existing one.", z.object({ answerId: answerId.optional(), key: z.string().regex(/^[a-z0-9-]{2,60}$/).optional(), title: z.string().min(1).max(200), body: z.string().min(1).max(50000) })),
  adapt_answer: tool("adaptAnswer", "assist", "Draft an adaptation of a library answer to a question and its limits. Returns a draft; saves nothing.", z.object({ answerId, question: z.string().min(1).max(2000), maxWords: z.number().int().positive().max(10000).optional(), maxCharacters: z.number().int().positive().max(100000).optional() })),

  // ---- apply anywhere: outside applications (the applicant's own records of applications to any funder) ----
  list_outside_applications: tool("listOutsideApplications", "applications:read", "List this workspace's outside applications: applications to funders anywhere, tracked here. Private to the workspace.", z.object({ stage: z.array(outsideStage).optional(), search: z.string().max(200).optional(), archived: z.boolean().default(false), ...paging })),
  get_outside_application: tool("getOutsideApplication", "applications:read", "Get one outside application with its questions, latest answers (with word and character counts), documents and tasks.", z.object({ outsideApplicationId })),
  create_outside_application: tool(
    "createOutsideApplication",
    "applications:write",
    "Start tracking an application to any funder. With source opengrants and the listing id, an application already tracking that listing is returned instead of a duplicate.",
    z.object({
      title: z.string().min(1).max(300),
      funderName: z.string().min(1).max(200),
      programName: z.string().max(300).optional(),
      source: z.enum(["manual", "opengrants", "link"]).default("manual"),
      sourceRef: z.string().min(1).max(300).optional().describe("The OpenGrants listing id, with source opengrants"),
      listingUrl: z.string().url().max(2000).optional(),
      portalUrl: z.string().url().max(2000).optional(),
      loiDue: isoDate.optional(),
      fullDue: isoDate.optional(),
      internalDue: isoDate.optional(),
      rolling: z.boolean().optional(),
      askAmount: decimalMoney.optional(),
      stage: z.enum(["prospect", "drafting"]).default("drafting"),
    }),
  ),
  add_outside_questions: tool("addOutsideQuestions", "applications:write", "Add a funder's questions from pasted text: the text is split on numbering and blank lines, and limits such as \"(250 words)\" or \"1,500 characters\" are read. Returns the questions made.", z.object({ outsideApplicationId, text: z.string().min(1).max(100_000), phase: z.enum(["loi", "full", "report"]).default("full") })),
  put_outside_answer: tool("putOutsideAnswer", "applications:write", "Save an answer to an outside question as a new version, marked as written by this agent (or from the library when libraryAnswerId is given). Returns word and character counts and whether it is over the limit.", z.object({ questionId: uuid("Outside question id"), body: z.string().max(100_000), libraryAnswerId: answerId.optional() })),
  set_outside_stage: tool("setOutsideStage", "applications:write", "Move an outside application to another stage: prospect, deciding, letter of inquiry, invited, drafting, withdrawn or not pursuing. Submissions and decisions are recorded with their own tools.", z.object({ outsideApplicationId, to: z.enum(["prospect", "deciding", "loi", "invited", "drafting", "withdrawn", "not_pursuing"]) })),
  record_outside_submission: tool("recordOutsideSubmission", "applications:write", "Record that the application was submitted to the funder (the GMS never submits anything): the date, how, and the confirmation. Keeps an as-submitted PDF of the answers. Always waits for a person's approval.", z.object({ outsideApplicationId, submittedAt: z.string().min(10).max(40).describe("RFC 3339 timestamp or YYYY-MM-DD"), method: z.enum(["portal", "email", "mail", "grants_gov", "other"]), confirmationRef: z.string().max(200).optional() }), { gated: true }),
  record_outside_decision: tool(
    "recordOutsideDecision",
    "applications:write",
    "Record the funder's decision on an outside application: awarded (with the amount), declined or withdrawn. Always waits for a person's approval.",
    z.object({ outsideApplicationId, outcome: z.enum(["awarded", "declined", "withdrawn"]), awardedAmount: decimalMoney.optional(), grantStart: isoDate.optional(), grantEnd: isoDate.optional(), notes: z.string().max(5000).optional(), nextCycleOn: isoDate.optional() }),
    { gated: true },
  ),

  // ---- write faster (v1.6.0): drafts save nothing; a person accepts the text through the answer save ----
  draft_outside_answer: tool("draftOutsideAnswer", "assist", "Draft an answer to an outside application's question from the organization's own library answers and profile facts. Unknown facts come back as [placeholders], figures from answers not verified in 12 months are flagged. Returns text only and saves nothing; save it with put_outside_answer.", z.object({ questionId: uuid("Outside question id") })),
  read_funder_guidelines: tool("readFunderGuidelines", "assist", "Read a funder's guidelines (pasted text, up to 60,000 characters) into proposed questions with limits and phase, deadlines and required documents. Saves nothing; add the questions with add_outside_questions after review.", z.object({ outsideApplicationId, text: z.string().min(1).max(60_000), phase: z.enum(["loi", "full"]).default("full") })),
  library_for_question: tool("libraryForQuestion", "library:read", "List the answer library for one outside question, most relevant first, each with the version (short, medium, long or full) that best fits the question's limit and whether it is stale.", z.object({ questionId: uuid("Outside question id") })),
  verify_answer: tool("verifyAnswer", "library:write", "Mark a library answer as verified: a person confirmed its facts are current. Answers not verified for 12 months show as stale.", z.object({ answerId })),
  list_vault_documents: tool("listVaultDocuments", "org:read", "List the organization's document vault (IRS letter, audit, financials, board list, budget, annual report, logo, other) with expiry. The assistant never reads these documents.", z.object({ docType: z.enum(["irs_letter", "audit", "financials", "board_list", "budget", "annual_report", "logo", "other"]).optional() })),
  use_vault_document: tool("useVaultDocument", "applications:write", "Attach a vault document to one of an outside application's required documents (by its label), or take it off with documentId null.", z.object({ outsideApplicationId, label: z.string().min(1).max(200), documentId: uuid("Vault document id").nullable() })),
  decide_go_no_go: tool("decideGoNoGo", "applications:write", "Record the go/no-go scorecard of a deciding outside application (eligibility pass/fail; fit, capacity, effort vs. amount and relationship 1-5) and move it: go to loi or drafting, no-go to not pursuing. Needs the workspace's scorecard switched on.", z.object({ outsideApplicationId, eligibility: z.enum(["pass", "fail"]), scores: z.object({ fit: z.number().int().min(1).max(5), capacity: z.number().int().min(1).max(5), effort: z.number().int().min(1).max(5), relationship: z.number().int().min(1).max(5) }), decision: z.enum(["go", "no_go"]), to: z.enum(["loi", "drafting"]).optional(), reason: z.string().max(2000).optional() })),
  comment_on_question: tool("commentOnQuestion", "applications:write", "Comment on an outside application's question, in the team's internal thread.", z.object({ questionId: uuid("Outside question id"), body: z.string().min(1).max(5000) })),
  create_milestones: tool("createMilestones", "applications:write", "Create internal milestone tasks (for example draft, review, final) with due dates on an outside application.", z.object({ outsideApplicationId, tasks: z.array(z.object({ title: z.string().min(1).max(300), dueOn: isoDate, assigneeUserId: uuid("Member user id").nullable().optional() })).min(1).max(10) })),
  // ---- win and keep it (v1.7.0) ----
  get_outside_award: tool("getOutsideAward", "applications:read", "Get an awarded outside application: amount per year, grant period, award letter, obligations, and payments received against the amount awarded.", z.object({ outsideApplicationId })),
  add_obligation: tool("addObligation", "applications:write", "Add an obligation to an outside award: a report, an expected payment, a payment received (amount and date only) or a condition, once or as a series every N months until the grant ends (at most 60).", z.object({ outsideApplicationId, kind: z.enum(["report", "payment_expected", "payment_received", "condition"]), title: z.string().min(1).max(300), dueOn: isoDate.optional(), amount: decimalMoney.optional(), notes: z.string().max(5000).optional(), series: z.object({ everyMonths: z.number().int().min(1).max(24), startOn: isoDate, endOn: isoDate.optional() }).optional() })),
  set_obligation_status: tool("setObligationStatus", "applications:write", "Move an obligation: due, done, received (a payment: the date and the amount that came in), missed, or back. A report is marked submitted with record_report_submission.", z.object({ obligationId: uuid("Obligation id"), to: z.enum(["upcoming", "due", "received", "done", "missed"]), completedOn: isoDate.optional(), amount: decimalMoney.optional() })),
  record_report_submission: tool("recordReportSubmission", "applications:write", "Record that a report was submitted to the funder (elsewhere): the date and the confirmation. Keeps an as-submitted PDF of its answers. Always waits for a person's approval.", z.object({ obligationId: uuid("Obligation id"), submittedAt: z.string().min(10).max(40).describe("RFC 3339 timestamp or YYYY-MM-DD"), confirmationRef: z.string().max(200).optional() }), { gated: true }),
  close_out_award: tool("closeOutAward", "applications:write", "Close out an outside award once every obligation is done or received. The stage stays awarded.", z.object({ outsideApplicationId })),
  get_funding_summary: tool("getFundingSummary", "applications:read", "Get the funding summary: outside and built-in applications by fiscal year (submitted, decided, awarded, declined), the win rate, and amounts asked and awarded.", z.object({})),
  get_import_preview: tool("getImportPreview", "applications:write", "Read an import check (dry run) a person made on the import screen: how many rows would be created, skipped or need a fix, the amounts by year, and the names of the columns left out as bank or identity data. Only a person imports the rows, in the GMS; no tool does it.", z.object({ importRunId: uuid("Import run id") })),
  // Social posting (v1.9.0): read only. No tool posts, schedules or connects an account; a person does, in the GMS.
  list_social_posts: tool("listSocialPosts", "awards:read", "List the social posts this workspace sent through Zernio about its awards, with each account's status and link and Zernio's counts (impressions, clicks, engagements). Reading only: no tool posts, schedules or connects an account.", z.object({ awardId: awardId.optional() })),
  get_digest_preview: tool("getDigestPreview", "applications:read", "Read next Monday's opt-in digest email for the signed-in person, as it would be written now: new_matches or deadlines in an applicant workspace, funder_activity in a funder one. Nothing is sent or recorded. Turning a digest on or off is a person's own choice; no tool does it.", z.object({ digest: z.enum(["new_matches", "deadlines"]) })),
  // Connected apps (v1.12.0): read only. Connecting Slack, choosing the channel and turning alerts on or off are a person's, in the GMS.
  get_slack_alerts: tool("getSlackAlerts", "workspace:admin", "Read the workspace's Slack alert settings (the channel, the events alerted, on or off) and the latest alerts sent (event and status only; no message text is kept). Reading only: no tool connects Slack, changes the alerts or posts a message.", z.object({})),
  alert_on_next_cycle: tool("alertOnNextCycle", "discovery", "Set a funding alert on an outside application's program name, to hear when the funder reopens.", z.object({ outsideApplicationId })),
  // ---- send to the funder (C4): a read only; emailing the package is a person's, in the GMS ----
  get_send_package: tool("getSendPackage", "applications:read", "Describe the package an outside application would be sent to a funder as: the cover, the questions in order and whether each is answered, the budget summary, the attached files (only this application's own and the vault documents used for its checklist), any answer that looks like a bank, card or identity number (then nothing can be built or sent), and the download paths of the PDF and ZIP. Emailing the package is done by a person in the GMS; no tool sends it.", z.object({ outsideApplicationId })),

  list_messages: tool("listMessages", "messages:read", "List message threads with funders, or the messages of one thread.", z.object({ threadId: threadId.optional(), applicationId: applicationId.optional(), awardId: awardId.optional(), ...paging })),

  list_application_collaborators: tool("listApplicationCollaborators", "applications:read", "List the people writing on an application, the named partners, and the fiscal sponsor. A funder sees the named partners only.", z.object({ applicationId })),
  invite_application_collaborator: tool("inviteApplicationCollaborator", "applications:write", "Invite another organization to edit or comment on this application. They cannot submit or withdraw. A person does this; an agent waits.", z.object({ applicationId, granteeWorkspaceId: uuid("The other organization's workspace id"), role: z.enum(["editor", "commenter"]) }), { gated: true }),
  add_application_partner: tool("addApplicationPartner", "applications:write", "Name a partner on this application, by workspace or by a name and an email. The award still goes to the lead.", z.object({ applicationId, partnerWorkspaceId: uuid("Partner workspace id").optional(), name: z.string().min(1).max(200).optional(), email: z.string().email().optional(), role: z.enum(["co_lead", "partner", "subrecipient"]), budgetShareMinor: z.number().int().nonnegative().optional() }), { gated: true }),
  confirm_partnership: tool("confirmPartnership", "applications:write", "Confirm or decline a partnership that names this workspace. A person does this.", z.object({ applicationId, partnerId: uuid("Partner row id"), accept: z.boolean().default(true) })),
  set_fiscal_sponsor: tool("setFiscalSponsor", "applications:write", "Name the fiscal sponsor for this application and invite them to approve it before it can be submitted.", z.object({ applicationId, sponsorWorkspaceId: uuid("Sponsor workspace id"), name: z.string().min(1).max(200), description: z.string().max(4000).default(""), contactEmail: z.string().email() }), { gated: true }),
  approve_as_sponsor: tool("approveAsSponsor", "applications:write", "Approve a sponsored application. Only a signed-in person in the sponsor's workspace can do this. An agent cannot.", z.object({ applicationId })),
  send_shared_report: tool("sendSharedReport", "requirements:write", "Send one accepted report to other funders' requirements. Each funder gets their own copy and their own addendum, and each requirement moves on its own.", z.object({ submissionId, targets: z.array(z.object({ requirementId, addendum: jsonObject.optional() })).min(1).max(20) }), { gated: true }),
  reply: tool("replyToThread", "messages:write", "Reply in a thread shared with a funder.", z.object({ threadId, body: z.string().min(1).max(10000), attachments: z.array(documentRef).max(10).default([]) })),
} as const;
