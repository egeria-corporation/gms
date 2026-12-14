// SPDX-License-Identifier: AGPL-3.0-only
// Human gates. A gated tool called by an agent returns `pending_approval` and runs only after a
// person approves it in the UI.

/** Gated unless the token carries an explicit `approvals:bypass` grant. */
export const DEFAULT_GATED_TOOLS = [
  "commit_decisions",
  "release_tranche",
  "submit_application",
  "sign_agreement",
  "accept_award",
  "send_communication",
  // Not in the spec's default list. Added because acceptance item 11 requires an agent's decline to
  // appear as pending approval, and a decline queues a letter to the applicant.
  "decline_application",
  // Giving an award directly emails a person outside the GMS under the funder's name.
  "create_direct_award",
  // Apply anywhere: recording what a person did elsewhere (submitted to a funder, the funder's answer).
  "record_outside_submission",
  "record_outside_decision",
  // Win and keep it: a report submitted to a funder elsewhere, recorded by a person.
  "record_report_submission",
  // Sharing a record, referring an application, and asking an applicant to allow it. A person does
  // these; an agent waits for approval. `approvals:bypass` still lifts them.
  "create_share",
  "refer_application",
  "request_applicant_consent_for_share",
  // Applicant collaboration. A person does these; an agent waits. Approving as the sponsor is
  // person-only and is not in this list: an agent cannot file it.
  "invite_application_collaborator",
  "add_application_partner",
  "set_fiscal_sponsor",
  "send_shared_report",
] as const;

/** Gated for every agent, whatever the token grants and whatever a workspace configures. This is
 * the stricter reading of the design note "Signing is a human gate: agents can prepare an
 * agreement, never sign one": money leaving, legal signature and offer acceptance always need a
 * person. */
export const NON_BYPASSABLE_TOOLS = ["sign_agreement", "accept_award", "release_tranche", "create_direct_award", "record_outside_submission", "record_outside_decision", "record_report_submission"] as const;

/**
 * Tools that do the work of several others. A gate on any of the parts holds the whole, so a
 * workspace that gates, say, `create_form` cannot have a form made through quick setup instead.
 */
export const COMPOSITE_TOOLS: Readonly<Record<string, readonly string[]>> = {
  quick_setup_competition: ["create_competition", "create_form", "set_stage_forms", "set_rubric"],
};

/** The tool and the tools it stands for: what a gate on any of them holds. */
export function gateNamesFor(tool: string): string[] {
  return [tool, ...(COMPOSITE_TOOLS[tool] ?? [])];
}

export interface GatePolicy {
  /** Extra tools a workspace (settings) or an API client (`gated_tools`) wants gated. Overrides can
   * only add gates; they never remove a default one. */
  additionalGatedTools?: readonly string[];
}

export function isNonBypassable(tool: string): boolean {
  return (NON_BYPASSABLE_TOOLS as readonly string[]).includes(tool);
}

export function isGated(tool: string, policy: GatePolicy = {}): boolean {
  return gateNamesFor(tool).some((t) => (DEFAULT_GATED_TOOLS as readonly string[]).includes(t) || isNonBypassable(t) || (policy.additionalGatedTools ?? []).includes(t));
}

/** Whether this call must wait for a person. Humans in the UI (no client) are the approval. */
export function requiresApproval(tool: string, caller: { clientId: string | null; approvalsBypass: boolean }, policy: GatePolicy = {}): boolean {
  if (caller.clientId === null) return false;
  if (isNonBypassable(tool)) return true;
  if (!isGated(tool, policy)) return false;
  return !caller.approvalsBypass;
}
