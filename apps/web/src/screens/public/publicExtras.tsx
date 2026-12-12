// SPDX-License-Identifier: AGPL-3.0-only
// Sections of the public funder and opportunity pages that a funder chooses to publish: past
// awards (only while the funder lists its awards), questions about applying, and guideline documents.
import { Fragment, useState } from "react";
import { Download, FileText, ShieldOff } from "lucide-react";
import type { PastAward, PublicDocument, PublicExtras } from "../../api/applicantFull.ts";
import type { PublicAward } from "../../api/awardSharing.ts";
import { useAwardSharingQuery } from "../../api/awardSharingHooks.ts";
import { useFullQuery } from "../../api/applicantFullHooks.ts";
import { useLaunchQuery } from "../../api/launchHooks.ts";
import { ContactLine } from "../../components/launch.tsx";
import { downloadCsv } from "../../lib/browser.ts";
import { formatMinor } from "../../lib/format.ts";

import { translator } from "../../i18n/index.tsx";

const t = translator("public");
export function PastAwards({ awards, handle }: { awards: PastAward[]; handle: string }) {
  const years = [...new Set(awards.map((a) => a.year))].sort().reverse();
  const [year, setYear] = useState(years[0] ?? "");
  const rows = awards.filter((a) => a.year === year);
  return (
    <section id="past">
      <div className="u-display-flex u-align-items-flex-end u-justify-content-space-between u-gap-sp-4 u-flex-wrap-wrap u-margin-bottom-sp-4">
        <div>
          <span className="eyebrow">{t("publicExtras.transparency")}</span>
          <h2 className="u-margin-bottom-0 u-margin-top-6px">{t("publicExtras.pastAwards")}</h2>
        </div>
        <div className="u-display-flex u-align-items-center u-gap-sp-3 fs-md u-flex-wrap-wrap">
          <span className="seg" role="group" aria-label={t("publicExtras.year")}>
            {years.map((y) => (
              <button key={y} type="button" className={y === year ? "on" : undefined} aria-pressed={y === year} onClick={() => setYear(y)}>
                {y}
              </button>
            ))}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-secondary"
            onClick={() => downloadCsv([["Year", "Recipient", "Amount", "Currency", "Purpose"], ...awards.map((a) => [a.year, a.recipient, a.amountMinor === null ? "" : (a.amountMinor / 100).toFixed(2), a.amountMinor === null ? "" : a.currency, a.purpose])], `${handle}-past-awards.csv`)}
          >
            <Download className="ic" aria-hidden="true" />
            {t("publicExtras.downloadCsv")}
          </button>
        </div>
      </div>
      <div className="tbl-wrap" tabIndex={0} role="region" aria-label={t("publicExtras.pastAwardsScrollable")}>
        <table className="tbl fs-lg">
          <caption className="sr">{t("publicExtras.awardsMadeIn", { year: String(year) })}</caption>
          <thead>
            <tr>
              <th scope="col">{t("publicExtras.year")}</th>
              <th scope="col">{t("publicExtras.recipient")}</th>
              <th scope="col" className="num">
                {t("publicExtras.amount")}
              </th>
              <th scope="col">{t("publicExtras.purpose")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((a, i) => (
              <tr key={`${a.recipient}-${i}`}>
                <td>{a.year}</td>
                <td className="b">{a.recipient}</td>
                <td className="num">{a.amountMinor === null ? <><span aria-hidden="true">—</span><span className="sr">{t("publicExtras.amountNotShown")}</span></> : formatMinor(a.amountMinor, a.currency)}</td>
                <td className="u-white-space-normal">{a.page ? <a href={new URL(a.page, window.location.origin).pathname}>{a.purpose}</a> : a.purpose}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

export function Faq({ faq, contactEmail }: { faq: PublicExtras["faq"]; contactEmail: string | null }) {
  if (faq.length === 0) return null;
  return (
    <section id="faq">
      <span className="eyebrow">{t("publicExtras.help")}</span>
      <h2 className="u-margin-top-6px">{t("publicExtras.questionsAboutApplying")}</h2>
      {faq.map((f) => (
        <details key={f.question}>
          <summary>{f.question}</summary>
          <p>{f.answer}</p>
        </details>
      ))}
      {contactEmail ? (
        <p className="u-margin-top-sp-4 fs-lg">
          {t.rich("publicExtras.somethingElseWriteTo", { contactEmail, link: (chunks) => <a href={`mailto:${contactEmail}`}>{chunks}</a> })}
        </p>
      ) : null}
    </section>
  );
}

/** The people a funder names on its public page. Renders nothing when it names nobody. */
export function PublicContacts({ handle }: { handle: string; name?: string }) {
  const q = useLaunchQuery((api) => api.publicContacts(handle), [handle]);
  const contacts = q.data ?? [];
  if (contacts.length === 0) return null;
  return (
    <section id="contact" aria-labelledby="contact-h">
      <span className="eyebrow">{t("publicExtras.contact")}</span>
      <h2 className="u-margin-top-6px" id="contact-h">
        {t("publicExtras.whoToAsk")}
      </h2>
      <div className="card">
        <div className="card-b">
          <dl className="kv fs-lg">
            {contacts.map((c) => (
              <Fragment key={`${c.name}|${c.email}`}>
                <dt>{c.title ?? t("publicExtras.contact")}</dt>
                <dd>
                  <ContactLine contact={c} />
                </dd>
              </Fragment>
            ))}
          </dl>
        </div>
      </div>
    </section>
  );
}

function listedPastAwards(awards: PublicAward[]): PastAward[] {
  return awards.map((a) => ({
    year: String(a.year),
    recipient: a.recipient.name,
    amountMinor: a.amount ? Math.round(Number(a.amount.amount) * 100) : null,
    currency: a.amount?.currency ?? "USD",
    purpose: a.purpose,
    page: a.links.page,
  }));
}

/** Past awards and questions for `/f/:handle`. Past awards follow the funder's listing switch. */
export function FunderExtras({ handle }: { handle: string }) {
  const query = useFullQuery((api) => api.publicExtras(handle), [handle]);
  const listed = useAwardSharingQuery((api) => api.funderAwards(handle), [handle]);
  const { faq, contactEmail } = query.status === "ready" ? query.data : { faq: [], contactEmail: null };
  const pastAwards = listed.status === "ready" ? listedPastAwards(listed.data.awards) : [];
  return (
    <>
      {pastAwards.length > 0 ? <PastAwards awards={pastAwards} handle={handle} /> : null}
      <Faq faq={faq} contactEmail={contactEmail} />
      <PublicContacts handle={handle} />
    </>
  );
}

export function DocumentList({ documents }: { documents: PublicDocument[] }) {
  if (documents.length === 0) return <p className="fs-lg u-color-og-gray-600">{t("publicExtras.noGuidelineDocumentsArePublished")}</p>;
  return (
    <ul className="u-display-flex u-flex-direction-column u-gap-sp-2">
      {documents.map((d) => (
        <li key={d.url}>
          <a href={d.url} className="doc u-text-decoration-none color-inherit">
            <span className="ft">
              <FileText className="ic" aria-hidden="true" />
            </span>
            <span className="grow">
              <span className="nm">{d.name}</span>
            </span>
            <Download className="ic" aria-hidden="true" />
            <span className="sr">{t("publicExtras.download")}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function OpportunityDocuments({ handle, slug }: { handle: string; slug: string }) {
  const query = useFullQuery((api) => api.publicDocuments(handle, slug), [handle, slug]);
  return query.status === "ready" ? <DocumentList documents={query.data} /> : null;
}

/** Published and built-in questions that ask the same thing, ignoring case and extra space. */
export function sameQuestion(a: string, b: string): boolean {
  const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
  return norm(a) === norm(b);
}

/** The funder's own published questions, as extra entries in an opportunity's FAQ list. */
export function PublishedFaq({ handle }: { handle: string }) {
  const query = useFullQuery((api) => api.publicExtras(handle), [handle]);
  if (query.status !== "ready") return null;
  return (
    <>
      {query.data.faq.map((f) => (
        <details key={f.question}>
          <summary>{f.question}</summary>
          <p>{f.answer}</p>
        </details>
      ))}
    </>
  );
}

/** Published questions for a funder, so a page can skip a built-in that repeats one. */
export function usePublishedQuestions(handle: string): string[] {
  const query = useFullQuery((api) => api.publicExtras(handle), [handle]);
  return query.status === "ready" ? query.data.faq.map((f) => f.question) : [];
}

/**
 * A funder whose organization is not verified with Passport, said plainly before anyone applies
 * (review NP-16). Applicants decide whether to share their details with it.
 */
export function UnverifiedFunderBanner({ name }: { name: string }) {
  return (
    <div className="bnr bnr-warn" role="note">
      <ShieldOff className="ic" aria-hidden="true" />
      <div>
        <div className="t">{t("publicExtras.notVerifiedWithOpengrantsPassport")}</div>
        <div className="d">{t("publicExtras.opengrantsHasNotCheckedThat", { name })}</div>
      </div>
    </div>
  );
}
