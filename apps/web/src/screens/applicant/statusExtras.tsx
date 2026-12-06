// SPDX-License-Identifier: AGPL-3.0-only
// The interview and decision sections of an application's status.
import { Link } from "react-router";
import { useState } from "react";
import { Calendar, Check } from "lucide-react";
import type { ApplicationEvent, ApplicationStatusView } from "../../api/applicant.ts";
import { useLaunchMutation, useLaunchQuery } from "../../api/launchHooks.ts";
import { StatusBadge } from "../../components/status.tsx";
import { ErrorBanner, fillRequiredLabel } from "../../components/ui.tsx";
import { formatDate } from "../../lib/format.ts";
import { intlLocale } from "../../i18n/index.tsx";
import { t } from "./i18n.ts";

const DECIDED = ["accepted", "declined", "waitlisted"];

const slotText = (v: unknown): string | null => {
  if (typeof v !== "string" || !v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString(intlLocale(), { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
};

/**
 * Interview scheduling: the funder offers times, the applicant picks one and confirms it. Shown
 * while the application is at interview, or once times have been offered.
 */
export function InterviewSection({ status, funder }: { status: ApplicationStatusView; funder: string }) {
  const interview = useLaunchQuery((api) => api.interview(status.id, "applicant"), [status.id]);
  const confirm = useLaunchMutation((api, slot: string) => api.confirmInterview(status.id, slot));
  const [choice, setChoice] = useState<string | null>(null);
  const events = status.timeline.filter((e) => e.type === "interview" || e.toStatus === "interview");
  const last: ApplicationEvent | undefined = events[events.length - 1];
  const state = interview.data;
  const proposed = state?.proposed ?? null;
  const confirmed = state?.confirmed?.slot ?? null;
  if (!proposed && events.length === 0 && status.status !== "interview") return null;

  async function submit() {
    if (!choice) return;
    const next = await confirm.run(choice);
    if (next) interview.set(next);
  }

  return (
    <section className="card" aria-labelledby="int-h">
      <div className="card-h">
        <h2 className="fs-xl" id="int-h">
          {t("statusExtras.interviewScheduling")}
        </h2>
        {confirmed ? (
          <span className="bdg bdg-ok">
            <Check className="ic" aria-hidden="true" />
            {t("statusExtras.timeConfirmed")}
          </span>
        ) : status.status === "interview" ? (
          <StatusBadge kind="application" status="interview" />
        ) : null}
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-10px">
        {interview.status === "error" && <ErrorBanner error={interview.error} onRetry={interview.reload} />}
        {proposed?.note ? <p>{proposed.note}</p> : last?.message ? <p>{last.message}</p> : <p>{t("statusExtras.invited", { funder })}</p>}
        {confirmed ? (
          <div className="card row u-padding-10px-sp-3 u-gap-sp-2" role="status">
            <Calendar className="ic" aria-hidden="true" />
            <span className="b">{slotText(confirmed)}</span>
            <span className="small muted">· {state?.confirmed?.at ? t("statusExtras.confirmedOn", { date: formatDate(state.confirmed.at) }) : t("statusExtras.confirmed")}</span>
          </div>
        ) : proposed && proposed.slots.length > 0 ? (
          <fieldset className="u-border-0 u-padding-0 u-margin-0 u-display-flex u-flex-direction-column u-gap-sp-2">
            <legend className="lbl u-margin-bottom-6px">
              {t("statusExtras.chooseTime", { funder })}
            </legend>
            <div className="u-display-grid u-grid-template-columns-repeat-2-minmax-0-1fr u-gap-sp-2">
              {proposed.slots.map((slot) => (
                <label key={slot} className={["card row u-padding-10px-sp-3 u-gap-sp-2 u-min-height-sp-11 u-cursor-pointer", choice === slot ? "u-border-color-og-teal" : ""].filter(Boolean).join(" ")}>
                  <input type="radio" name="interview-slot" value={slot} checked={choice === slot} onChange={() => setChoice(slot)} />
                  <span className="b">{slotText(slot)}</span>
                </label>
              ))}
            </div>
          </fieldset>
        ) : (
          <p className="small muted">{t("statusExtras.noTimesYet", { funder })}</p>
        )}
        {proposed?.location ? <p className="small muted">{proposed.location}</p> : null}
        {confirm.error !== null && <ErrorBanner error={confirm.error} />}
        <div className="row wrap">
          {!confirmed && proposed && proposed.slots.length > 0 && (
            <button type="button" className="btn btn-primary" disabled={!choice || confirm.state === "saving"} title={!choice ? fillRequiredLabel() : undefined} onClick={submit}>
              {t("statusExtras.confirmThisTime")}
            </button>
          )}
          <a href="#msg-h" className="btn btn-secondary">
            {confirmed ? t("statusExtras.askToChangeItInThe") : t("statusExtras.noneOfTheseWorkReplyIn")}
          </a>
        </div>
        <p className="help">{confirmed ? t("statusExtras.funderTold", { funder }) : t("statusExtras.funderSees", { funder })}</p>
      </div>
    </section>
  );
}

export function DecisionSection({ status, funder, base, awardId }: { status: ApplicationStatusView; funder: string; base: string; awardId?: string | null }) {
  const decided = DECIDED.includes(status.status);
  const event = [...status.timeline].reverse().find((e) => e.toStatus && DECIDED.includes(e.toStatus));
  return (
    <section className="card" aria-labelledby="dec-h">
      <div className="card-h">
        <h2 className="fs-xl" id="dec-h">
          {t("statusExtras.decision")}
        </h2>
        {decided ? <StatusBadge kind="application" status={status.status} /> : null}
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-10px">
        {!decided ? (
          <p className="muted">{t("statusExtras.noDecisionYet", { funder })}</p>
        ) : (
          <>
            <p className="fs-lg">
              {event ? t("statusExtras.decidedOn", { funder, date: formatDate(event.at) }) : t("statusExtras.decided", { funder })}{" "}
              {status.status === "accepted" ? t("statusExtras.theAwardAndItsAgreementAre") : status.status === "waitlisted" ? t("statusExtras.yourApplicationIsOnTheWaitlist") : t("statusExtras.theLetterWasSentToYour")}
            </p>
            {event?.message ? <p>{event.message}</p> : null}
            {status.status === "accepted" ? (
              <Link to={awardId ? `${base}/grants/${awardId}/offer` : `${base}/grants`} className="btn btn-primary u-align-self-flex-start">
                {t("statusExtras.openTheAward")}
              </Link>
            ) : (
              <Link to={`${base}/find`} className="small b">
                {t("statusExtras.findOtherFunding")}
              </Link>
            )}
          </>
        )}
      </div>
    </section>
  );
}
