// SPDX-License-Identifier: AGPL-3.0-only
// Answer library: reusable answers the team inserts into applications. Editing an answer saves a
// new version; applications that used an earlier version keep the text they inserted.
import { useEffect, useState } from "react";
import { BookOpen, CalendarCheck, Plus } from "lucide-react";
import type { Answer } from "../../api/applicant.ts";
import { useApplicantApi, useApplicantMutation } from "../../api/applicantHooks.ts";
import { libraryWithMeta, type LibraryAnswer } from "../../api/writeKeep.ts";
import { useWKMutation, useWKQuery } from "../../api/writeKeepHooks.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { Loaded, timeAgo } from "../../components/applicant.tsx";
import { ApplicantShell } from "../../components/shells.tsx";
import { EmptyState, ErrorBanner, Field, fillRequiredLabel, nothingToSaveLabel, problemFor, SaveNote } from "../../components/ui.tsx";
import { formatDate } from "../../lib/format.ts";
import { applicantAccess } from "../../lib/roles.ts";
import { countText } from "../../lib/outside.ts";
import { STALE_AFTER_MONTHS, VARIANT_KEYS, VARIANT_WORDS, type VariantKey, type Variants } from "../../lib/writeKeep.ts";
import { AdaptPanel } from "./answerAdapt.tsx";
import { StaleBadge } from "./outside/writeFaster.tsx";
import { t, useApplicantText } from "./i18n.ts";
import { variantLabel } from "./labels.ts";

/** When the answer was last checked, the short, medium and long versions, and its tags. */
function KeepCurrent({ answer, onChanged }: { answer: LibraryAnswer; onChanged: (saved: LibraryAnswer | null) => void }) {
  const [variants, setVariants] = useState<Variants>(answer.variants ?? {});
  const [tags, setTags] = useState((answer.tags ?? []).join(", "));
  const verify = useWKMutation((api) => api.verifyAnswer(answer.id));
  const save = useWKMutation((api) => api.updateAnswerMeta(answer.id, { variants, tags: tags.split(",").map((t) => t.trim()).filter(Boolean) }));
  const initialTags = (answer.tags ?? []).join(", ");
  const dirty = tags !== initialTags || VARIANT_KEYS.some((k) => (variants[k] ?? "") !== (answer.variants?.[k] ?? ""));
  return (
    <section className="card" aria-labelledby={`keep-${answer.id}`}>
      <div className="card-h">
        <div>
          <h2 className="fs-xl" id={`keep-${answer.id}`}>
            {t("answerLibrary.keepItCurrent")}
          </h2>
          <p className="small muted">{t("answerLibrary.staleNote", { months: STALE_AFTER_MONTHS })}</p>
        </div>
        <SaveNote state={save.state === "saved" && !dirty ? "saved" : verify.state === "saved" ? "saved" : "idle"} savedText={verify.state === "saved" && save.state !== "saved" ? t("answerLibrary.markedAsVerified") : t("answerLibrary.saved")} />
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-14px">
        <div className="row u-gap-10px u-flex-wrap-wrap">
          <StaleBadge lastVerifiedAt={answer.lastVerifiedAt} />
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            disabled={verify.state === "saving"}
            onClick={async () => {
              const saved = await verify.run();
              if (saved) onChanged(saved);
            }}
          >
            <CalendarCheck className="ic" aria-hidden="true" />
            {verify.state === "saving" ? t("answerLibrary.saving") : t("answerLibrary.markAsVerified")}
          </button>
          <span className="small muted">
            {answer.lastVerifiedAt ? t("answerLibrary.lastChecked", { date: formatDate(answer.lastVerifiedAt) }) : t("answerLibrary.neverChecked")} {t("answerLibrary.markOnce")}
          </span>
        </div>
        {verify.error ? <ErrorBanner error={verify.error} title={t("answerLibrary.itWasNotMarkedAsVerified")} /> : null}
        <div className="u-display-flex u-flex-direction-column u-gap-10px">
          <span className="eyebrow">{t("answerLibrary.shorterAndLongerVersions")}</span>
          <p className="small muted u-margin-0">{t("answerLibrary.whenAQuestionHasALimit")}</p>
          {VARIANT_KEYS.map((k: VariantKey) => (
            <Field key={k} id={`var-${k}-${answer.id}`} label={t("answerLibrary.variantField", { name: variantLabel(k), words: VARIANT_WORDS[k] })} help={t("answerLibrary.wordsCount", { count: countText(variants[k] ?? "").words })}>
              <textarea id={`var-${k}-${answer.id}`} className={["ta", k === "short" ? "u-min-height-sp-14" : "u-min-height-88px"].filter(Boolean).join(" ")} value={variants[k] ?? ""} onChange={(e) => setVariants({ ...variants, [k]: e.target.value })} />
            </Field>
          ))}
        </div>
        <Field id={`tags-${answer.id}`} label={t("answerLibrary.tags")} help={t("answerLibrary.separateThemWithCommasSuchAs")}>
          <input id={`tags-${answer.id}`} className="inp" value={tags} onChange={(e) => setTags(e.target.value)} />
        </Field>
        {save.error ? <ErrorBanner error={save.error} title={t("answerLibrary.theVersionsAndTagsWereNot")} /> : null}
      </div>
      <div className="card-f">
        <button
          type="button"
          className="btn btn-primary"
          disabled={!dirty || save.state === "saving"}
          title={!dirty ? nothingToSaveLabel() : undefined}
          onClick={async () => {
            // On the API this saves a new version of the answer, under a new id.
            const saved = await save.run();
            if (saved) onChanged(saved);
          }}
        >
          {t("answerLibrary.saveVersionsAndTags")}
        </button>
      </div>
    </section>
  );
}

const countWords = (s: string) => (s.trim() ? s.trim().split(/\s+/).length : 0);

function AnswerEditor({ answer, onSaved, onCancel }: { answer: Answer | null; onSaved: (a: Answer, replaced: string | null) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(answer?.title ?? "");
  const [body, setBody] = useState(answer?.body ?? "");
  useEffect(() => {
    setTitle(answer?.title ?? "");
    setBody(answer?.body ?? "");
  }, [answer?.id]);
  const save = useApplicantMutation((api) => (answer ? api.updateAnswer(answer.id, { title, body }) : api.createAnswer({ title, body })));
  const dirty = title !== (answer?.title ?? "") || body !== (answer?.body ?? "");
  const used = (answer?.usedIn ?? []) as { applicationId?: string; title?: string }[];

  return (
    <form
      className="card"
      aria-label={answer ? t("answerLibrary.editTitle", { title: answer.title }) : t("answerLibrary.newAnswer")}
      onSubmit={async (e) => {
        e.preventDefault();
        const saved = await save.run();
        if (saved) onSaved(saved, answer?.id ?? null);
      }}
    >
      <div className="card-h">
        <div>
          <h2 className="fs-xl">{answer ? answer.title : t("answerLibrary.newAnswer")}</h2>
          {answer && (
            <p className="small muted">
              {t("answerLibrary.versionUpdated", { version: String(answer.version), ago: timeAgo(answer.updatedAt) })}
            </p>
          )}
        </div>
        <SaveNote state={save.state} savedText={answer ? t("answerLibrary.savedAsANewVersion") : t("answerLibrary.saved")} />
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-4">
        {save.error && !problemFor(save.error, "title") ? <ErrorBanner error={save.error} /> : null}
        <Field id="ans-title" label={t("answerLibrary.title")} required error={problemFor(save.error, "title")}>
          <input className="inp" id="ans-title" value={title} onChange={(e) => setTitle(e.target.value)} required />
        </Field>
        <Field id="ans-body" label={t("answerLibrary.answer")} help={t("answerLibrary.plainTextAdjustItToEach")}>
          <textarea className="ta u-min-height-220px" id="ans-body" value={body} onChange={(e) => setBody(e.target.value)} />
        </Field>
        <div className="counter">{t("answerLibrary.wordsCount", { count: countWords(body) })}</div>
        {answer && (
          <div>
            <div className="eyebrow u-margin-bottom-6px">
              {t("answerLibrary.usedIn")}
            </div>
            {used.length === 0 ? (
              <p className="small muted">{t("answerLibrary.notUsedInAnApplicationYet")}</p>
            ) : (
              <ul className="u-display-flex u-flex-direction-column u-gap-sp-1 fs-md">
                {used.map((u, i) => (
                  <li key={i}>{u.title ?? u.applicationId}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      <div className="card-f">
        <button className="btn btn-primary" type="submit" disabled={save.state === "saving" || !dirty || !title.trim()} title={!title.trim() ? fillRequiredLabel() : !dirty ? nothingToSaveLabel() : undefined}>
          {answer ? t("answerLibrary.saveNewVersion") : t("answerLibrary.saveAnswer")}
        </button>
        <button className="btn btn-ghost" type="button" onClick={onCancel}>
          {answer ? t("answerLibrary.discardChanges") : t("answerLibrary.cancel")}
        </button>
      </div>
    </form>
  );
}

export default function AnswerLibrary() {
  useApplicantText();
  const ws = useWorkspace("applicant");
  const canEdit = applicantAccess(ws.member.role).library;
  const applicant = useApplicantApi();
  // The library with each answer's last check, versions and tags (v1.6).
  const query = useWKQuery<LibraryAnswer[]>((api) => libraryWithMeta(() => applicant.answers(), api), [ws.id, applicant]);
  const [selected, setSelected] = useState<string | "new" | null>(null);

  return (
    <>
      <title>{t("answerLibrary.pageTitle", { workspace: ws.name })}</title>
      <ApplicantShell active="Answer library">
        <main className="main">
          <div className="ph">
            <div>
              <div className="title">
                <h1>{t("answerLibrary.answerLibrary")}</h1>
              </div>
              <div className="meta">
                <span>{t("answerLibrary.writeItOnceInsertItInto")}</span>
              </div>
            </div>
            <div className="actions">
              {canEdit ? (
              <button className="btn btn-primary" type="button" onClick={() => setSelected("new")}>
                <Plus className="ic" aria-hidden="true" />
                {t("answerLibrary.newAnswer")}
              </button>
              ) : (
                <p className="small muted">{t("access.cannotChangeLibrary")}</p>
              )}
            </div>
          </div>
          <Loaded query={query} label={t("answerLibrary.loadingYourAnswers")}>
            {(answers) => {
              const current = selected === "new" ? null : (answers.find((a) => a.id === selected) ?? answers[0] ?? null);
              const editing = selected === "new" || current;
              return answers.length === 0 && selected !== "new" ? (
                <div className="card">
                  <EmptyState
                    icon={BookOpen}
                    title={t("answerLibrary.noSavedAnswersYet")}
                    actions={
                      canEdit ? (
                      <button className="btn btn-primary" type="button" onClick={() => setSelected("new")}>
                        {t("answerLibrary.writeYourFirstAnswer")}
                      </button>
                      ) : (
                        <p className="small muted">{t("access.cannotChangeLibrary")}</p>
                      )
                    }
                  >
                    {t("answerLibrary.missionNeedEvaluationApproachTheParagraphs")}
                  </EmptyState>
                </div>
              ) : (
                <div className="u-display-grid u-grid-template-columns-minmax-0-1fr-minmax-0-1-6fr u-gap-sp-5 u-align-items-start">
                  <ul className="card u-display-flex u-flex-direction-column u-padding-sp-2" aria-label={t("answerLibrary.answers")}>
                    {answers.map((a) => {
                      const on = selected !== "new" && current?.id === a.id;
                      return (
                        <li key={a.id}>
                          <button
                            type="button"
                            className={["btn btn-ghost btn-block u-height-auto u-padding-10px-sp-3 u-justify-content-flex-start u-text-align-left", on ? "u-background-og-teal-soft" : ""].filter(Boolean).join(" ")}
                            aria-pressed={on}
                            onClick={() => setSelected(a.id)}

                          >
                            <span className="u-display-flex u-flex-direction-column u-gap-3px u-min-width-0">
                              <span className="b">{a.title}</span>
                              <span className="small muted u-font-weight-400">
                                {t("answerLibrary.listMeta", { version: String(a.version), words: a.words, used: (a.usedIn ?? []).length })}
                              </span>
                              <span className="u-font-weight-400">
                                <StaleBadge lastVerifiedAt={a.lastVerifiedAt} compact />
                              </span>
                              {(a.tags ?? []).length > 0 && (
                                <span className="row u-gap-sp-1 u-flex-wrap-wrap u-font-weight-400">
                                  {(a.tags ?? []).map((t) => (
                                    <span key={t} className="tag">
                                      {t}
                                    </span>
                                  ))}
                                </span>
                              )}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  <div className="u-display-flex u-flex-direction-column u-gap-sp-5">
                    {editing && canEdit && (
                      <AnswerEditor
                        answer={current}
                        onCancel={() => setSelected(answers[0]?.id ?? null)}
                        onSaved={(saved, replaced) => {
                          // A new version arrives under a new id and takes the old one's place.
                          query.set(replaced ? answers.map((a) => (a.id === replaced ? { ...a, ...saved } : a)) : [saved, ...answers]);
                          setSelected(saved.id);
                          query.reload();
                        }}
                      />
                    )}
                    {selected !== "new" && current && !canEdit ? <p className="small muted">{current.body}</p> : null}
                    {selected !== "new" && current && canEdit ? <KeepCurrent
                        key={`${current.id}-${current.lastVerifiedAt ?? ""}`}
                        answer={current}
                        onChanged={(saved) => {
                          if (saved?.id) setSelected(saved.id);
                          query.reload();
                        }}
                      /> : null}
                    {selected !== "new" && current && canEdit ? <AdaptPanel key={current.id} answer={current} /> : null}
                  </div>
                </div>
              );
            }}
          </Loaded>
        </main>
      </ApplicantShell>
    </>
  );
}
