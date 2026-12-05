// SPDX-License-Identifier: AGPL-3.0-only
// Figures the demo shows in more than one place. The public page, Find funding, the dashboard
// and Analytics all read these, so a number cannot disagree with itself.

/** Housing Stability 2027, in dollars. The public page and Find funding use this pair. */
export const HOUSING_STABILITY_MIN_DOLLARS = 25_000;
export const HOUSING_STABILITY_MAX_DOLLARS = 100_000;

/**
 * Status of each seeded Riverbend application, in the order `funder.ts` creates them.
 * Analytics counts these records. A new application in that seed belongs in this list.
 */
export const DEMO_APPLICATION_STATUSES = [
  "accepted",
  "under_review",
  "screening",
  "under_review",
  "submitted",
  "submitted",
  "submitted",
  "declined",
  "submitted",
] as const;

export function demoApplicationCounts(): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const status of DEMO_APPLICATION_STATUSES) counts[status] = (counts[status] ?? 0) + 1;
  return counts;
}

/** How many of those applications are on the letter-of-intent stage (the rest are full proposals). */
export const DEMO_LOI_APPLICATIONS = 4;
