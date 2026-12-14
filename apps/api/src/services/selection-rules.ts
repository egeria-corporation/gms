// SPDX-License-Identifier: AGPL-3.0-only
// Selection rules stored on a competition stage and exposed only as customFields.gms.stages.
// A missing selection is review, which is how every stage behaved before lotteries.
import { z } from "zod";

export const SELECTION_METHODS = ["review", "lottery", "review_then_lottery", "lottery_then_review"] as const;
export type SelectionMethod = (typeof SELECTION_METHODS)[number];

export const selectionInput = z
  .object({
    method: z.enum(SELECTION_METHODS),
    slots: z.number().int().positive().max(100_000).optional(),
    budgetMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
    strata: z.array(z.object({ key: z.string().trim().min(1).max(80), slots: z.number().int().nonnegative().max(100_000) }).strict()).max(50).optional(),
    /** A tag on the application, such as region:north, size:small, budget:under-100k, or first-time, and how many tickets it adds (1 to 5). */
    weights: z.array(z.object({ tag: z.string().trim().min(1).max(80), weight: z.number().int().min(1).max(5) }).strict()).max(50).optional(),
    alternates: z.number().int().nonnegative().max(100_000).optional(),
    fixedAmountMinor: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
    announceAt: z.iso.datetime().nullable().optional(),
  })
  .strict();

export type SelectionRules = z.infer<typeof selectionInput>;

export interface StoredSelection extends SelectionRules {
  commit?: string;
  beaconRound?: number;
}

export function isLottery(method: string | undefined): boolean {
  return method === "lottery" || method === "review_then_lottery" || method === "lottery_then_review";
}

/** What is wrong with a lottery's rules, or null when they can lock. Review stages have nothing to check. */
export function rulesProblem(rules: SelectionRules | null | undefined): string | null {
  if (!rules || !isLottery(rules.method)) return null;
  if (rules.slots === undefined && rules.budgetMinor === undefined) return "A lottery needs a number of awards or a budget";
  return null;
}

export function selectionOf(stage: { selection?: unknown } | null | undefined): StoredSelection {
  const raw = stage?.selection;
  if (!raw || typeof raw !== "object") return { method: "review" };
  const method = (raw as { method?: unknown }).method;
  const known = method === "lottery" || method === "review_then_lottery" || method === "lottery_then_review" || method === "review" ? method : "review";
  return { ...(raw as StoredSelection), method: known };
}
