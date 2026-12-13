// SPDX-License-Identifier: AGPL-3.0-only
// The application beside the queue. The queue stays the page; this reads answers, eligibility,
// reviews, and messages. The full record stays at /applications/:id.
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { X } from "lucide-react";
import { useApiQuery } from "../../api/hooks.ts";
import { ErrorBanner, Loading } from "../../components/ui.tsx";
import { explainResult } from "../../lib/eligibilityText.ts";
import { EligibilityIcon, Messages, ResponseCard, Reviews } from "./ApplicationDetail.tsx";
import { EligibilityMark } from "./shared.tsx";
import { t } from "./i18n.ts";

const FOCUSABLE = "a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex='-1'])";
const SHEET = "(max-width: 1023px)";

function useSheet() {
  const [sheet, setSheet] = useState(() => window.matchMedia(SHEET).matches);
  useEffect(() => {
    const mq = window.matchMedia(SHEET);
    const sync = () => setSheet(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);
  return sheet;
}

export function ApplicationPeek({ id, base, onClose }: { id: string; base: string; onClose: () => void }) {
  const app = useApiQuery((api) => api.getApplication(id), [id]);
  const heading = useRef<HTMLHeadingElement>(null);
  const root = useRef<HTMLElement>(null);
  const sheet = useSheet();
  useEffect(() => {
    heading.current?.focus();
  }, [id]);
  useEffect(() => {
    if (!sheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || !root.current) return;
      const items = [heading.current, ...root.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el): el is HTMLElement => el !== null && root.current!.contains(el));
      const unique = [...new Set(items)];
      if (!unique.length || !root.current.contains(document.activeElement)) return;
      const first = unique[0]!;
      const last = unique[unique.length - 1]!;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [sheet]);

  const a = app.status === "ready" ? app.data : null;
  return (
    <aside ref={root} className="app-peek card" role={sheet ? "dialog" : "complementary"} aria-modal={sheet || undefined} aria-labelledby="peek-title">
      <div className="card-h">
        <h2 id="peek-title" className="fs-lg grow" ref={heading} tabIndex={-1}>
          {a?.title ?? t("applicationDetail.loadingApplication")}
        </h2>
        <button type="button" className="iconbtn" aria-label={t("funderApplications.closePreview")} onClick={onClose}>
          <X className="ic" aria-hidden="true" />
        </button>
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-4">
        {app.status === "loading" && <Loading label={t("applicationDetail.loadingApplication")} />}
        {app.status === "error" && <ErrorBanner error={app.error} onRetry={app.reload} />}
        {a && (
          <>
            <Link to={`${base}/applications/${a.id}`} className="small b">
              {t("funderApplications.openTheApplication")}
            </Link>
            <section aria-labelledby="peek-answers">
              <h3 id="peek-answers" className="fs-md">{t("applicationDetail.answers")}</h3>
              {(a.formResponses ?? []).map((r) => (
                <ResponseCard key={`${r.formId}-${r.formVersion}`} r={r} />
              ))}
              {!a.formResponses?.length && <p className="muted small">{t("applicationDetail.nothingRecordedYet")}</p>}
            </section>
            <section aria-labelledby="peek-eligibility">
              <h3 id="peek-eligibility" className="fs-md row u-gap-sp-2">
                {t("applicationDetail.eligibility")} <EligibilityMark value={a.eligibilityResults?.eligible ?? a.eligibility} />
              </h3>
              <ul className="rc">
                {(a.eligibilityResults?.results ?? []).map((r, i) => (
                  <li key={i} className={`rc-row ${r.outcome === "pass" ? "rc-pass" : r.outcome === "fail" ? "rc-fail" : "rc-unk"}`}>
                    <EligibilityIcon outcome={r.outcome} />
                    <div>
                      <div className="l">{r.label}</div>
                      <div className="r">{explainResult(r)}</div>
                    </div>
                  </li>
                ))}
              </ul>
              {!a.eligibilityResults?.results.length && <p className="muted small">{t("applicationDetail.thisOpportunityHasNo")}</p>}
            </section>
            <Reviews app={a} base={base} />
            <Messages applicationId={a.id} />
          </>
        )}
      </div>
    </aside>
  );
}
