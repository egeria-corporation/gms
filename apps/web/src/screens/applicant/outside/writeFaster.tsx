// SPDX-License-Identifier: AGPL-3.0-only
// Writing faster as a team (v1.6): the AI draft panel (drafts from the organization's own library
// and facts, with what it used, what it did not know and which figures need checking), the "AI
// use" note, comments per question, reuse from an earlier report, and the library freshness badge.
// AI actions appear only when the server says the assistant is on; a draft is never saved until
// the person accepts it.
import { useState } from "react";
import { BookOpen, CalendarCheck, CalendarX, MessageSquare, Send, Sparkles, X } from "lucide-react";
import type { ApplicantMember } from "../../../api/applicant.ts";
import type { AssistStatus } from "../../../api/applicantFull.ts";
import type { OutsideQuestion } from "../../../api/outside.ts";
import type { AnswerDraft, LibraryAnswer, PriorReportAnswer } from "../../../api/writeKeep.ts";
import { useWKMutation, useWKQuery } from "../../../api/writeKeepHooks.ts";
import { CopyButton } from "../../../components/CopyButton.tsx";
import { Dialog } from "../../../components/Dialog.tsx";
import { Loaded, timeAgo } from "../../../components/applicant.tsx";
import { quotaSpent, QuotaSpentNote } from "../../../components/launch.tsx";
import { ErrorBanner, Notice } from "../../../components/ui.tsx";
import { formatDate } from "../../../lib/format.ts";
import { countText } from "../../../lib/outside.ts";
import { isStale, splitUnknowns, STALE_AFTER_MONTHS } from "../../../lib/writeKeep.ts";
import { t } from "../i18n.ts";

// ------------------------------------------------------------------------------------ freshness

/** "Verified Mar 2026", or "Needs checking" (icon and words) once a year has passed or it never was. */
export function StaleBadge({ lastVerifiedAt, compact = false }: { lastVerifiedAt: string | null | undefined; compact?: boolean }) {
  if (isStale(lastVerifiedAt)) {
    return (
      <span className="bdg bdg-warn" title={lastVerifiedAt ? t("outsideWriteFaster.lastVerified", { date: formatDate(lastVerifiedAt) }) : t("outsideWriteFaster.neverVerified")}>
        <CalendarX className="ic" aria-hidden="true" />
        {compact ? t("outsideWriteFaster.needsChecking") : lastVerifiedAt ? t("outsideWriteFaster.needsCheckingVerified", { date: formatDate(lastVerifiedAt) }) : t("outsideWriteFaster.needsCheckingNeverVerified")}
      </span>
    );
  }
  return (
    <span className="bdg bdg-ok">
      <CalendarCheck className="ic" aria-hidden="true" />
      {compact ? t("outsideWriteFaster.verified") : t("outsideWriteFaster.verifiedOn", { date: formatDate(lastVerifiedAt) })}
    </span>
  );
}

// ------------------------------------------------------------------------------------ draft

/** "[placeholders]" marked so the person sees what the material did not say. */
export function DraftText({ text }: { text: string }) {
  return (
    <p className="u-white-space-pre-wrap">
      {splitUnknowns(text).map((p, i) =>
        p.unknown ? (
          <mark key={i} className="ins u-background-s-warn-bg text-warn u-fw-700">
            {p.text}
          </mark>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </p>
  );
}

const quotaLine = (q: AssistStatus["quota"]) => (q && q.limit !== undefined ? t("outsideWriteFaster.quota", { left: Math.max(0, q.remaining ?? q.limit - (q.used ?? 0)), limit: q.limit }) : null);

/**
 * Drafts an answer from the library and the organization's facts. Accept saves it as a new version
 * marked as drafted with AI; Edit puts it in the editor (still marked when saved); Discard drops it.
 */
export function DraftPanel({
  question,
  library,
  status,
  onStatusChange,
  onAccept,
  onEdit,
  onClose,
  accepting,
}: {
  question: OutsideQuestion;
  library: LibraryAnswer[];
  status: AssistStatus;
  onStatusChange: () => void;
  onAccept: (text: string) => void;
  onEdit: (text: string) => void;
  onClose: () => void;
  accepting: boolean;
}) {
  const [draft, setDraft] = useState<AnswerDraft | null>(null);
  const write = useWKMutation((api) => api.draftAnswer(question.id));
  const spent = quotaSpent(status.quota);
  const used = draft ? library.filter((a) => draft.usedAnswerIds.includes(a.id)) : [];
  const titleOf = (id: string | null) => library.find((a) => a.id === id)?.title ?? t("outsideWriteFaster.aLibraryAnswer");
  const headId = `draft-${question.id}`;
  return (
    <section className="assist" aria-labelledby={headId}>
      <div className="hd">
        <Sparkles className="ic u-c-agent" aria-hidden="true" />
        <h3 id={headId}>{t("outsideWriteFaster.aiDraft")}</h3>
        <span className="draft-mark">{t("outsideWriteFaster.draftReviewBeforeUse")}</span>
        {quotaLine(status.quota) && <span className="quota">{quotaLine(status.quota)}</span>}
        <button className={["iconbtn", quotaLine(status.quota) ? "" : "u-margin-left-auto"].filter(Boolean).join(" ")} type="button" aria-label={t("outsideWriteFaster.closeTheAiDraft")} onClick={onClose}>
          <X className="ic" aria-hidden="true" />
        </button>
      </div>
      <div className="u-padding-14px-sp-4 u-display-flex u-flex-direction-column u-gap-10px fs-md">
        <p>{t("outsideWriteFaster.theAssistantWritesFromYourAnswer")}</p>
        {!draft && (
          <button
            type="button"
            className="btn btn-sm btn-secondary u-align-self-flex-start"

            disabled={spent || write.state === "saving"}
            onClick={async () => {
              const d = await write.run();
              if (d) setDraft(d);
              onStatusChange();
            }}
          >
            <Sparkles className="ic" aria-hidden="true" />
            {write.state === "saving" ? t("outsideWriteFaster.writingADraft") : t("outsideWriteFaster.writeADraft")}
          </button>
        )}
        {spent ? <QuotaSpentNote resetsAt={status.quota?.resetsAt} /> : null}
        {write.error ? <ErrorBanner error={write.error} title={t("outsideWriteFaster.theAssistantCouldNotWriteA")} /> : null}
        {draft && (
          <div className="u-border-1px-dashed-s-agent-fg u-r-sm u-padding-10px-sp-3 u-bg-agent u-display-flex u-flex-direction-column u-gap-10px" role="status" aria-label={t("outsideWriteFaster.theDraft")}>
            <DraftText text={draft.draft} />
            <span className="small muted">
              {t("outsideWriteFaster.counts", { words: countText(draft.draft).words, chars: countText(draft.draft).chars })}
              {draft.overLimit ? ` · ${t("outsideWriteFaster.overLimit")}` : ""}
            </span>
            <div className="small">
              <span className="b">{t("outsideWriteFaster.drawnFrom")} </span>
              {used.length ? (
                <ul className="u-display-inline-flex u-gap-sp-2 u-flex-wrap-wrap u-list-style-none u-padding-0 u-margin-0" aria-label={t("outsideWriteFaster.libraryAnswersUsed")}>
                  {used.map((a) => (
                    <li key={a.id} className="row u-gap-6px">
                      <span className="prov prov-library">
                        <BookOpen className="ic" aria-hidden="true" />
                        {a.title}
                      </span>
                      <StaleBadge lastVerifiedAt={a.lastVerifiedAt} compact />
                    </li>
                  ))}
                </ul>
              ) : (
                <span className="muted">{t("outsideWriteFaster.yourOrganizationsDetailsOnlyNoLibrary")}</span>
              )}
            </div>
            {draft.unknowns.length > 0 && (
              <div className="small">
                <span className="b">{t("outsideWriteFaster.fillInBeforeYouUseIt")} </span>
                {draft.unknowns.map((u) => `[${u}]`).join(", ")}
              </div>
            )}
            {draft.staleFlags.length > 0 && (
              <Notice tone="warn" title={t("outsideWriteFaster.checkTheseFigures")}>
                <ul className="u-margin-0 u-padding-left-18px">
                  {draft.staleFlags.map((f, i) => (
                    <li key={i}>
                      {f.lastVerifiedAt
                        ? t("outsideWriteFaster.staleFigure", { figure: f.figure, source: titleOf(f.answerId), date: formatDate(f.lastVerifiedAt), months: STALE_AFTER_MONTHS })
                        : t("outsideWriteFaster.staleFigureNever", { figure: f.figure, source: titleOf(f.answerId), months: STALE_AFTER_MONTHS })}
                    </li>
                  ))}
                </ul>
              </Notice>
            )}
            <div className="row u-gap-sp-2 u-flex-wrap-wrap">
              <button type="button" className="btn btn-sm btn-primary" disabled={accepting} onClick={() => onAccept(draft.draft)}>
                {accepting ? t("outsideWriteFaster.saving") : t("outsideWriteFaster.acceptTheDraft")}
              </button>
              <button type="button" className="btn btn-sm btn-secondary" onClick={() => onEdit(draft.draft)}>
                {t("outsideWriteFaster.editBeforeSaving")}
              </button>
              <button type="button" className="btn btn-sm btn-ghost" onClick={() => setDraft(null)}>
                {t("outsideWriteFaster.discard")}
              </button>
              <CopyButton value={draft.draft} what={t("outsideWriteFaster.theDraftLower")} label={t("outsideWriteFaster.copyDraft")} className="btn btn-sm btn-ghost" />
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

// ------------------------------------------------------------------------------------ AI use

/** Names the questions whose current answer was drafted with AI. Nothing when there are none. */
export function AiUseNote({ questions }: { questions: OutsideQuestion[] }) {
  const assisted = questions.map((q, i) => ({ q, n: i + 1 })).filter(({ q }) => q.answer?.provenance === "assist");
  if (!assisted.length) return null;
  return (
    <div className="bnr bnr-agent" role="note" aria-label={t("outsideWriteFaster.aiUse")}>
      <Sparkles className="ic" aria-hidden="true" />
      <div>
        <div className="t">{t("outsideWriteFaster.aiUse")}</div>
        <div className="d">
          {t("outsideWriteFaster.aiUseBody", { count: assisted.length, list: assisted.map((x) => x.n).join(", ") })}
        </div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------------------------ comments

export function CommentsPanel({ applicationId, question, n, members, readOnly }: { applicationId: string; question: OutsideQuestion; n: number; members: ApplicantMember[]; readOnly: boolean }) {
  const list = useWKQuery((api) => api.comments(applicationId, question.id), [applicationId, question.id]);
  const [body, setBody] = useState("");
  const add = useWKMutation((api, text: string) => api.addComment(question.id, text));
  const nameOf = (id: string | null) => members.find((m) => m.userId === id)?.name ?? t("outsideWriteFaster.aTeammate");
  return (
    <section className="u-border-top-1px-solid-og-gray-100 u-padding-top-10px u-display-flex u-flex-direction-column u-gap-sp-2" aria-label={t("outsideWriteFaster.commentsOnQuestion", { n })}>
      <Loaded query={list} label={t("outsideWriteFaster.loadingComments")}>
        {(comments) =>
          comments.length === 0 ? (
            <p className="small muted">{t("outsideWriteFaster.noCommentsYetOnlyYourTeam")}</p>
          ) : (
            <ul className="u-display-flex u-flex-direction-column u-gap-6px u-list-style-none u-padding-0 u-margin-0" aria-label={t("outsideWriteFaster.comments")}>
              {comments.map((c) => (
                <li key={c.id} className="cmt">
                  <div className="hd">
                    <span className="who">{nameOf(c.authorUserId)}</span>
                    <span>{timeAgo(c.createdAt)}</span>
                  </div>
                  <div className="bd u-white-space-pre-wrap">
                    {c.body}
                  </div>
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
      {!readOnly && (
        <form
          className="composer"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!body.trim()) return;
            if (await add.run(body.trim())) {
              setBody("");
              list.reload();
            }
          }}
        >
          <label className="sr" htmlFor={`cmt-${question.id}`}>
            {t("outsideWriteFaster.commentOnQuestion", { n })}
          </label>
          <textarea id={`cmt-${question.id}`} className="ta grow u-min-height-sp-10" placeholder={t("outsideWriteFaster.addACommentForYourTeam")} value={body} onChange={(e) => setBody(e.target.value)} />
          <button type="submit" className="btn btn-sm btn-secondary" disabled={!body.trim() || add.state === "saving"}>
            <Send className="ic" aria-hidden="true" />
            {add.state === "saving" ? t("outsideWriteFaster.posting") : t("outsideWriteFaster.post")}
          </button>
        </form>
      )}
      {add.error ? <ErrorBanner error={add.error} title={t("outsideWriteFaster.theCommentWasNotPosted")} /> : null}
    </section>
  );
}

export const CommentsButton = ({ open, onToggle }: { open: boolean; onToggle: () => void }) => (
  <button type="button" className="btn btn-sm btn-ghost" aria-expanded={open} onClick={onToggle}>
    <MessageSquare className="ic" aria-hidden="true" />
    {t("outsideWriteFaster.comments")}
  </button>
);

// ------------------------------------------------------------------------------------ reuse

/** Earlier report answers in this workspace; choosing one saves it as a new version marked as reused. */
export function ReuseDialog({ question, obligationId, onInsert, onClose, busy, error }: { question: OutsideQuestion; obligationId: string; onInsert: (a: PriorReportAnswer) => void; onClose: () => void; busy: boolean; error: unknown }) {
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  // Answers to other reports' questions, the most relevant to this question first.
  const list = useWKQuery((api) => api.priorReportAnswers(obligationId, { questionId: question.id, ...(search ? { q: search } : {}) }), [obligationId, question.id, search]);
  return (
    <Dialog open onClose={onClose} labelledBy="reuse-title" size="lg">
      <div className="hd">
        <div>
          <h3 className="fs-lg" id="reuse-title">
            {t("outsideWriteFaster.reuseFromAnEarlierReport")}
          </h3>
          <p className="small muted">{question.prompt}</p>
        </div>
        <button className="iconbtn" type="button" aria-label={t("outsideWriteFaster.close")} onClick={onClose}>
          <X className="ic ic-md" aria-hidden="true" />
        </button>
      </div>
      <div className="bd u-max-height-60vh u-overflow-auto">
        <form
          className="row u-gap-sp-2"

          onSubmit={(e) => {
            e.preventDefault();
            setSearch(q);
          }}
        >
          <label className="sr" htmlFor="reuse-q">
            {t("outsideWriteFaster.searchEarlierReportAnswers")}
          </label>
          <input id="reuse-q" type="search" className="inp" placeholder={t("outsideWriteFaster.aWordFromTheQuestionOr")} value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="submit" className="btn btn-secondary">
            {t("outsideWriteFaster.search")}
          </button>
        </form>
        <Loaded query={list} label={t("outsideWriteFaster.loadingEarlierReports")}>
          {(rows) =>
            rows.length === 0 ? (
              <p className="muted">{search ? t("outsideWriteFaster.noPriorMatch") : t("outsideWriteFaster.noPriorYet")}</p>
            ) : (
              <ol className="u-display-flex u-flex-direction-column u-gap-10px" aria-label={t("outsideWriteFaster.earlierReportAnswers")}>
                {rows.map((r) => (
                  <li key={r.answerId} className="card u-padding-sp-3-14px u-display-flex u-flex-direction-column u-gap-6px">
                    <span className="small muted">
                      {[r.applicationTitle, r.funderName].filter(Boolean).join(" · ")}
                      {r.obligationTitle ? ` · ${r.obligationTitle}` : ""}
                      {r.submittedAt ? ` · ${t("outsideWriteFaster.submittedOn", { date: formatDate(r.submittedAt) })}` : ""}
                    </span>
                    <span className="b">{r.prompt}</span>
                    <p className="u-white-space-pre-wrap fs-md">{r.body}</p>
                    <button type="button" className="btn btn-sm btn-secondary u-align-self-flex-start" disabled={busy} onClick={() => onInsert(r)} aria-label={t("outsideWriteFaster.useAnswerTo", { prompt: r.prompt })}>
                      {t("outsideWriteFaster.useThisAnswer")}
                    </button>
                  </li>
                ))}
              </ol>
            )
          }
        </Loaded>
        {error ? <ErrorBanner error={error} title={t("outsideWriteFaster.theAnswerWasNotInserted")} /> : null}
      </div>
    </Dialog>
  );
}
