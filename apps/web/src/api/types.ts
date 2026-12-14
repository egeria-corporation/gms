// SPDX-License-Identifier: AGPL-3.0-only
// Shapes of the `/gms` and `/gms/public` routes the web app reads and writes.
//
// These mirror what the Worker answers (apps/api/src/services/*), and test/contract.test.ts holds
// every one of them to the real Worker in-process and to the mock, so neither can drift.
//
// Most are typed here, not taken from the generated schema (`schema.d.ts`), because the TypeSpec
// models for these routes do not yet describe what the Worker returns. Known differences, spec vs
// Worker: Program (`budget` Money / `fiscalYear` string vs `budgetAmountMinor` / number),
// GmsOpportunity, GmsCompetition and GmsForm (a nested `cg` record vs flat fields), Readiness
// (`passed`/`failed`/`lines`/`fixUrl` vs `summary`/`items`/`fixHref`), PassportLinkStatus
// (`canSendFunds` vs `check` + `canDebit`), Invitation (no `id`/`acceptUrl`), EligibilityRequest (no
// `rules`/`org`/`profile`), the member list (paginated `items` vs `data`), FunderPage and
// OpportunityPage (untyped objects), and nullability (`null` vs omitted). Where the spec is exact
// (`Me`, `MyWorkspace`, and the enums below) the generated types are used.
import type { FormSchema, MappingSchema, UiElement, FieldMeta, FormTranslations, JsonObject, OpportunityTranslations } from "@gms/forms";
import type { Evaluation, Rule } from "@gms/rules";
import type { components } from "./schema.d.ts";

export type { Evaluation, Rule };

export interface Money {
  amount: string;
  currency: string;
}

/** CommonGrants `Event` (single date, date range or other), as stored on opportunities and competitions. */
export interface CgEvent {
  name: string;
  eventType: "singleDate" | "dateRange" | "other";
  date?: string;
  time?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
  details?: string;
}

/** CommonGrants `OppFunding`. */
export interface OppFunding {
  details?: string;
  totalAmountAvailable?: Money;
  minAwardAmount?: Money;
  maxAwardAmount?: Money;
  minAwardCount?: number;
  maxAwardCount?: number;
  estimatedAwardCount?: number;
}

/** CommonGrants `OppTimeline`. */
export interface OppTimeline {
  postDate?: CgEvent;
  closeDate?: CgEvent;
  otherDates?: Record<string, CgEvent>;
}

export type OpportunityStatus = "forecasted" | "open" | "closed";
export type CompetitionStatus = "draft" | "open" | "closed";

export interface Brand {
  logoUrl?: string | null;
  accent?: string | null;
  onAccent?: string | null;
  fontPreference?: string | null;
}

export interface WorkspaceRecord {
  id: string;
  kind: "funder" | "applicant";
  handle: string;
  displayName: string;
  legalName: string | null;
  passportOrgId: string | null;
  verificationLevel: string | null;
  profileSource: Verification["source"];
  verification: Verification;
  /** The self-declared profile; null for a Passport workspace and for one with no profile. */
  profile: SelfDeclaredProfile | null;
  brand: Brand;
  settings: Record<string, unknown>;
  status: string;
}

export interface CreateWorkspaceInput {
  kind: "funder" | "applicant";
  handle: string;
  displayName: string;
  legalName?: string;
  brand?: Brand;
  /** A workspace set up without Passport: the organization's own, unverified description of itself. */
  profile?: SelfDeclaredProfile;
}

/** Where an organization's details come from, and how far they are verified. */
export type Verification = components["schemas"]["Models.Verification"];
/** An organization's description of itself, entered in the GMS. Never shown as verified. */
export type SelfDeclaredProfile = components["schemas"]["Models.SelfDeclaredProfile"];
export type SelfDeclaredProfilePatch = components["schemas"]["Models.SelfDeclaredProfilePatch"];
export type WorkspaceProfile = components["schemas"]["Models.WorkspaceProfile"];

export interface WorkspaceWrite {
  workspace: WorkspaceRecord;
  /** E.g. the accent failed the contrast check and the system accent is used instead. */
  warnings: string[];
}

export interface Member {
  userId: string;
  role: string;
  email?: string | null;
  expiresAt?: string | null;
  mfaEnrolledAt?: string | null;
}

export interface InvitationInput {
  email: string;
  role: string;
  expiresInDays?: number;
}
export interface Invitation {
  id: string;
  email: string;
  role: string;
  expiresAt: string;
  acceptUrl: string;
}

export type CheckState = components["schemas"]["Models.TriState"];

export interface PassportStatus {
  linked: boolean;
  passportOrgId?: string | null;
  clientId?: string | null;
  scopes?: string[];
  linkedAt?: string | null;
  lastOkAt?: string | null;
  check: { state: CheckState; reason: string };
  canDebit: boolean | null;
}

export interface Program {
  id: string;
  name: string;
  description: string | null;
  fiscalYear: number | null;
  budgetAmountMinor: number | null;
  currency: string;
  defaults: Record<string, unknown>;
  /** The fund the program belongs to (api/funds.ts); absent on a program made before funds, which is the default fund's. */
  fundId?: string | null;
  /** Who can see this program's calls. Absent on a program saved before visibility, which is public. */
  visibility?: "public" | "unlisted" | "private";
  createdAt: string;
  updatedAt: string;
}
export type ProgramInput = Partial<Pick<Program, "description" | "fiscalYear" | "budgetAmountMinor" | "currency" | "defaults">> & { name: string; fundId?: string };

export interface RubricCriterion {
  key: string;
  label: string;
  description?: string;
  weight: number;
  scale: { type: "numeric"; min: number; max: number } | { type: "categorical"; options: { value: string; label?: string; score: number }[] };
  guidance?: string;
}
export interface Rubric {
  id: string;
  version: number;
  name: string;
  criteria: RubricCriterion[];
  overall: { recommendations?: string[]; spreadThreshold?: number };
  shared: boolean;
}
export type RubricInput = Pick<Rubric, "name" | "criteria"> & { overall?: Rubric["overall"] };

export type PublishFlags = components["schemas"]["Models.PublishSettings"];

export interface Opportunity {
  id: string;
  programId: string | null;
  slug: string;
  title: string;
  description: string;
  status: OpportunityStatus;
  funding: OppFunding;
  keyDates: OppTimeline;
  acceptedApplicantTypes: string[];
  /** An empty `{ all: [] }` when the opportunity has no rules. */
  eligibilityRules: Rule;
  publish: PublishFlags;
  /** Who can see this call. Absent on a call saved before visibility: public, or unlisted when the public page is off. */
  visibility?: "public" | "unlisted" | "private";
  /** Who may start an application. Absent means anyone who can see the call. */
  applyAccess?: "open" | "invited";
  /** How many applications one organization may have. Absent means one per competition. */
  applicationLimit?: "none" | "per_competition" | "per_opportunity" | "per_program_per_fiscal_year";
  customFields: Record<string, unknown>;
  /** The title, summary and eligibility labels in other languages (the API sends `{}` when none). Never holds an assistant draft. */
  translations?: OpportunityTranslations;
  published: boolean;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export type OpportunityInput = Partial<
  Pick<Opportunity, "slug" | "description" | "programId" | "funding" | "keyDates" | "acceptedApplicantTypes" | "eligibilityRules" | "publish" | "customFields" | "translations" | "visibility" | "applyAccess" | "applicationLimit">
> & { title: string };

export interface CompetitionInvitation {
  id: string;
  competitionId: string;
  email: string | null;
  applicantWorkspaceId: string | null;
  organizationName: string | null;
  status: "sent" | "accepted" | "revoked" | "expired";
  expiresAt: string;
  sentCount: number;
  acceptedWorkspaceId: string | null;
  createdAt: string;
}

export interface OpportunityPreview {
  commonGrants: unknown;
  publicUrl: string;
  brand: Brand;
  publish: PublishFlags;
}

export interface Stage {
  key: string;
  label: string;
  /** form id → pinned published version. */
  forms: Record<string, number>;
  opens?: string | null;
  closes?: string | null;
  rubricId?: string | null;
  reviewers?: string | null;
  entryFrom: string[];
  requiresSubmission: boolean;
  decisionRequired: boolean;
}

export interface Competition {
  id: string;
  opportunityId: string;
  title: string;
  description: string | null;
  instructions: string | null;
  status: CompetitionStatus;
  keyDates: Record<string, unknown>;
  stages: Stage[];
  forms: Record<string, number>;
  acceptedApplicantTypes: string[];
  createdAt: string;
  updatedAt: string;
}
export interface CompetitionInput {
  opportunityId: string;
  title: string;
  description?: string | null;
  instructions?: string | null;
}

export interface ChecklistItem {
  key: string;
  state: CheckState;
  label: string;
  reason: string;
  fixHref: string | null;
}
export interface Checklist {
  ready: boolean;
  summary: { pass: number; fail: number; unknown: number };
  items: ChecklistItem[];
}

/** `POST /gms/opportunities/{id}/quick-setup`: what quick setup made or reused, and the launch checklist. */
export interface QuickSetupResult {
  competition: Competition;
  /** The form pinned to the first stage; null when that stage takes no submission. */
  form: { id: string; version: number; title: string } | null;
  /** The rubric on the first stage; null when that stage records no decision. */
  rubric: { id: string; version: number; name: string } | null;
  /** What this run made; false means it was there already and was reused. */
  created: { competition: boolean; form: boolean; rubric: boolean };
  checklist: Checklist;
}

export type FormPurpose = components["schemas"]["Models.FormPurpose"];

export interface FormSummary {
  id: string;
  version: number;
  title: string;
  description: string | null;
  instructions: string | null;
  purpose: FormPurpose;
  status: "draft" | "published";
  publishedAt: string | null;
  supersedesFormVersion: number | null;
  shared: boolean;
  createdAt: string;
  updatedAt: string;
}
export interface FormRecord extends FormSummary {
  jsonSchema: FormSchema;
  uiSchema: UiElement;
  mappingFromCommonGrants: MappingSchema;
  mappingToCommonGrants: MappingSchema;
  fieldMeta: Record<string, FieldMeta>;
  /** The funder's text in other languages (the API sends `{}` when none): part of the version. */
  translations?: FormTranslations;
}
export interface FormInput {
  title: string;
  description?: string | null;
  instructions?: string | null;
  purpose?: FormPurpose;
  jsonSchema?: FormSchema;
  uiSchema?: UiElement;
  mappingFromCommonGrants?: MappingSchema;
  mappingToCommonGrants?: MappingSchema;
  fieldMeta?: Record<string, FieldMeta>;
  translations?: FormTranslations;
  copyFrom?: { id: string; version?: number };
}
export type FormPatch = Partial<Omit<FormInput, "copyFrom">>;

export interface EvaluateInput {
  rules?: Rule;
  opportunityId?: string;
  org?: JsonObject;
  profile?: JsonObject;
  applicant?: { type?: string };
}

// ---- public pages (`/gms/public/funders/...`) ----
export interface PublicFunder {
  handle: string;
  name: string;
  /** The workspace's own name when it differs from the Passport legal name in `name`. */
  workspaceName?: string | null;
  brand: { logoUrl: string | null; accent: string | null; onAccent: string | null };
  mission: string | null;
  website: string | null;
  verificationLevel: string | null;
  verification: Verification;
  /**
   * "Powered by OpenGrants Grant Management System" in the page footer. Off only when false; a
   * server that does not send it yet means on (the funder's default).
   */
  poweredBy?: boolean;
}
export interface PublicOpportunityCard {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: OpportunityStatus;
  funding: OppFunding;
  keyDates: OppTimeline;
  acceptedApplicantTypes: string[];
  /** The funder page card offers Apply only when this is true (the opportunity and a competition are open). */
  acceptingApplications?: boolean;
}
export interface FunderPageData {
  funder: PublicFunder;
  opportunities: PublicOpportunityCard[];
  /** The funder's funds with their published opportunities, when the server sends them (api/funds.ts). */
  funds?: { name: string; slug: string; description: string | null; isDefault: boolean; opportunityIds: string[] }[];
  /** The awards the funder lists (award sharing); null or absent while it does not list awards. */
  pastAwards?: { recipient: string | null; title: string; awardedAmount: { amount: string; currency: string } | null; year: number; page?: string | null }[] | null;
}
export interface PublicStage {
  key: string;
  label: string;
  opens: string | null;
  closes: string | null;
  requiresSubmission: boolean;
}
export interface PublicCompetition {
  id: string;
  title: string;
  description: string | null;
  instructions: string | null;
  status: CompetitionStatus;
  keyDates: Record<string, unknown>;
  stages: PublicStage[];
}
export interface OpportunityPageData {
  funder: PublicFunder;
  opportunity: PublicOpportunityCard & {
    publishedAt: string | null;
    /** In the reader's language where the funder translated them. */
    eligibility: string[];
    fund?: { name: string; slug: string; isDefault: boolean } | null;
    /** The language the title is shown in (the reader's where translated, else the funder's). */
    language?: "en" | "es";
    /** The funder's reviewed title and summary in each other language (the page's meta and share card). */
    translations?: Partial<Record<"en" | "es", { title?: string; description?: string }>>;
  };
  competitions: PublicCompetition[];
  commonGrants: unknown;
  links: { json: string; page: string };
}

/** `/gms/public/embed/funders/{handle}/opportunities/{slug}`: what the embeddable apply widget shows. */
export interface EmbedWidgetData {
  funder: { handle: string; name: string; brand: PublicFunder["brand"]; verified: boolean };
  opportunity: {
    slug: string;
    title: string;
    status: OpportunityStatus;
    closeDate: { name: string; date: string } | null;
    opensDate: string | null;
    acceptedApplicantTypes: string[];
    /** Up to three rule labels; `moreEligibility` counts the rest. */
    eligibility: string[];
    moreEligibility: number;
  };
  acceptingApplications: boolean;
  poweredBy: boolean;
  links: { page: string };
}

/** CommonGrants `FormBase`, as `/common-grants/competitions/{id}` embeds it. */
export interface CgForm {
  id: string;
  title: string;
  description?: string;
  version?: string;
  instructions?: string;
  jsonSchema: FormSchema;
  uiSchema: UiElement;
}
export interface CgCompetition {
  id: string;
  title: string;
  forms: { forms: Record<string, CgForm> };
}

/** A field-level problem the API reports with a 422 (`errors[]` of the CommonGrants error shape). */
export interface FieldProblem {
  path?: string;
  field?: string;
  message: string;
}
