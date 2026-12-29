// SPDX-License-Identifier: AGPL-3.0-only
// A reviewer's Today: the applications waiting on them, each with a due date and a time estimate
// from the rubric. Creating a program is not their job, so this home never offers it.
import { Link } from "react-router";
import { ClipboardCheck } from "lucide-react";
import { useApiQuery } from "../../api/hooks.ts";
import type { ReviewAssignment } from "../../api/funder.ts";
import { useServices } from "../../app/services.tsx";
import { ErrorBanner, Loading } from "../../components/ui.tsx";
import { formatDate } from "../../lib/format.ts";
import { ASSIGNMENT_LOOK, assignmentName } from "./ReviewerAssignments.tsx";
import { t } from "./i18n.ts";

const OPEN = new Set<ReviewAssignment["status"]>(["assigned", "coi_declared", "in_progress"]);
const MINUTES_PER_CRITERION = 4;
const MIN_REVIEW_MINUTES = 10;

/** About how long a review takes, from the rubric's criteria. Unknown when the rubric is not loaded. */
export function reviewMinutes(criteria: number | undefined): number | null {
  if (criteria === undefined || criteria <= 0) return null;
  return Math.max(MIN_REVIEW_MINUTES, criteria * MINUTES_PER_CRITERION);
}

export function ReviewerHome({ handle }: { handle: string }) {
  const { meState } = useServices();
  const meId = meState.status === "ready" ? meState.me.userId : null;
  const assignments = useApiQuery((api) => api.listAssignments(), []);
  const rubrics = useApiQuery((api) => api.listRubrics(), []);
  const mine = (assignments.data ?? []).filter((a) => meId !== null && a.reviewerUserId === meId);
  const open = mine.filter((a) => OPEN.has(a.status));
  const minutesOf = (a: ReviewAssignment) => reviewMinutes(rubrics.data?.find((r) => r.id === a.rubricId && r.version === a.rubricVersion)?.criteria.length);

  if (assignments.status === "loading" || meId === null) return <Loading label={t("funderDashboard.loadingReviews")} />;
  if (assignments.status === "error") return <ErrorBanner error={assignments.error} onRetry={assignments.reload} />;

  return (
    <section className="card" aria-labelledby="review-h">
      <div className="card-h">
        <h2 id="review-h" className="fs-xl">{t("funderDashboard.toReview", { count: open.length })}</h2>
      </div>
      {open.length === 0 ? (
        <p className="card-b">{t("reviewerAssignments.thankYouThereIs")}</p>
      ) : (
        <ul>
          {open.map((a) => {
            const look = ASSIGNMENT_LOOK[a.status];
            const minutes = minutesOf(a);
            const start = a.status === "assigned";
            return (
              <li key={a.id} className="review-q hairline pad-row">
                <span className={`bdg bdg-${look.tone}`}>
                  <ClipboardCheck className="ic" aria-hidden="true" />
                  {look.label}
                </span>
                <span className="grow">{assignmentName(a)}</span>
                {a.dueAt && <span className="small muted">{t("funderDashboard.reviewDue", { date: formatDate(a.dueAt) })}</span>}
                {minutes !== null && <span className="small muted">{t("reviewerScoring.aboutMinutes", { minutes })}</span>}
                <Link to={start ? `/review/assignments?ws=${encodeURIComponent(handle)}` : `/review/score/${a.id}?ws=${encodeURIComponent(handle)}`} className="btn btn-sm btn-secondary">
                  {start ? t("reviewerAssignments.declareConflictsAndOpen") : t("reviewerAssignments.continueScoring")}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
