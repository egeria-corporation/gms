// SPDX-License-Identifier: AGPL-3.0-only
// The one thing the applicant dashboard leads with. Overdue reports come first, then an
// application that closes within two weeks and still has problems, then an offer to accept or
// sign, then a report that is due, then a draft with problems.
import type { ValidationError } from "@gms/forms";
import { daysUntil, openTiming } from "./format.ts";

export const CLOSING_WINDOW_DAYS = 14;

export interface UpNextProblem extends ValidationError {
  /** The form section the field sits in, so Fix can open there. */
  section: string | null;
}

export interface UpNextApplication {
  id: string;
  title: string;
  status: string;
  closes: string | null;
  problems: UpNextProblem[];
}

export interface UpNextReport {
  id: string;
  title: string;
  awardTitle: string;
  status: string;
  dueAt: string | null;
}

export interface UpNextOffer {
  id: string;
  title: string;
  /** Accept the award, or sign an agreement that is already waiting. */
  kind: "accept" | "sign";
}

export type UpNextKind = "overdue-report" | "closing" | "offer" | "report-due" | "draft";

export interface UpNext {
  kind: UpNextKind;
  title: string;
  href: string;
  /** The application, report, or award this step is about, so the list under it does not repeat it. */
  subjectId: string;
  /** Shown under the title. The screen turns these into sentences. */
  problems: UpNextProblem[];
  /** Days until close, for a closing application. */
  days: number | null;
}

export function pickUpNext(input: { now?: Date; applications: UpNextApplication[]; reports: UpNextReport[]; offers: UpNextOffer[] }, base: string): UpNext | null {
  const now = input.now;
  const timing = (r: UpNextReport) => openTiming(r.status, r.dueAt, now);
  const overdue = input.reports.filter((r) => timing(r) === "overdue").sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  if (overdue[0]) return reportNext("overdue-report", overdue[0], base);
  const closing = input.applications
    .filter((a) => (a.status === "draft" || a.status === "revision_requested") && a.problems.length > 0)
    .map((a) => ({ a, days: daysUntil(a.closes, now) }))
    .filter((x): x is { a: UpNextApplication; days: number } => x.days !== null && x.days <= CLOSING_WINDOW_DAYS)
    .sort((p, q) => p.days - q.days);
  if (closing[0]) return applicationNext("closing", closing[0].a, base, closing[0].days);
  const offer = input.offers[0];
  if (offer) {
    return {
      kind: "offer",
      title: offer.title,
      href: offer.kind === "sign" ? `${base}/grants/${offer.id}` : `${base}/grants/${offer.id}/offer`,
      subjectId: offer.id,
      problems: [],
      days: null,
    };
  }
  const due = input.reports.filter((r) => timing(r) === "due").sort((a, b) => (a.dueAt ?? "").localeCompare(b.dueAt ?? ""));
  if (due[0]) return reportNext("report-due", due[0], base);
  const draft = input.applications
    .filter((a) => (a.status === "draft" || a.status === "revision_requested") && a.problems.length > 0)
    .sort((a, b) => (a.closes ?? "9").localeCompare(b.closes ?? "9"));
  if (draft[0]) return applicationNext("draft", draft[0], base, daysUntil(draft[0].closes, now));
  return null;
}

function reportNext(kind: "overdue-report" | "report-due", report: UpNextReport, base: string): UpNext {
  return { kind, title: report.title, subjectId: report.id, href: `${base}/reports?r=${encodeURIComponent(report.id)}`, problems: [], days: null };
}

function applicationNext(kind: "closing" | "draft", app: UpNextApplication, base: string, days: number | null): UpNext {
  const section = app.problems.find((p) => p.section)?.section;
  const href = `${base}/applications/${app.id}/edit${section ? `?section=${encodeURIComponent(section)}` : ""}`;
  return { kind, title: app.title, subjectId: app.id, href, problems: app.problems, days };
}
