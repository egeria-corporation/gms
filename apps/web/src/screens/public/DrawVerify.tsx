// SPDX-License-Identifier: AGPL-3.0-only
// Anyone with the link re-runs the lottery in the browser and sees whether the published order matches.
import { useState } from "react";
import { Link, useParams } from "react-router";
import { draw } from "@gms/selection";
import { ApiError, type PublicDraw } from "../../api/client.ts";
import { useApiQuery } from "../../api/hooks.ts";
import { NotFound } from "../../components/NotFound.tsx";
import { ErrorBanner, Notice } from "../../components/ui.tsx";
import { translator } from "../../i18n/index.tsx";
import { PublicFrame, PublicState } from "./PublicFrame.tsx";

const t = translator("public");

type Verdict = "matches" | "differs";

async function check(data: PublicDraw): Promise<Verdict | null> {
  if (!data.secret || !data.beacon || !data.result) return null;
  const again = await draw(data.entries, { slots: data.rules.slots, budgetMinor: data.rules.budgetMinor, strata: data.rules.strata, alternates: data.rules.alternates }, data.secret, data.beacon);
  const same = again.selected.join("\n") === data.result.selected.join("\n") && again.alternates.map((a) => `${a.position}:${a.id}`).join("\n") === data.result.alternates.map((a) => `${a.position}:${a.id}`).join("\n");
  return same ? "matches" : "differs";
}

export default function DrawVerify() {
  const { handle = "", slug = "" } = useParams();
  const page = useApiQuery((api) => api.publicDraw(handle, slug), [handle, slug]);
  const funder = useApiQuery((api) => api.publicFunder(handle), [handle]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);

  if (page.status === "loading" || funder.status === "loading") return <PublicState title={t("draw.heading")} />;
  if (page.status === "error") {
    if (page.error instanceof ApiError && page.error.status === 404) return <NotFound />;
    return (
      <PublicState title={t("draw.heading")}>
        <ErrorBanner error={page.error} onRetry={page.reload} />
      </PublicState>
    );
  }
  if (funder.status === "error") return <NotFound />;

  const data = page.data;
  const yours = data.yours ? t(data.yours.outcome === "selected" ? "draw.selected" : data.yours.outcome === "alternate" ? "draw.alternate" : "draw.notDrawn") : null;

  return (
    <PublicFrame funder={funder.data.funder} nav={<Link to={`/f/${handle}/o/${slug}`}>{slug}</Link>}>
      <main className="wrap-c u-padding-block-sp-6">
        <h1>{t("draw.heading")}</h1>
        <p id="draw-wait" className="lede">{t("draw.lede")}</p>
        <p>{t("draw.noNames")}</p>
        {data.waiting && <Notice tone="info" title={t("draw.waiting")}>{data.waiting}</Notice>}
        {yours && data.yours && <Notice tone="info" title={t("draw.yourPosition", { position: String(data.yours.position) })}>{yours}</Notice>}
        <p>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!data.secret || !data.beacon || !data.result}
            aria-describedby="draw-wait"
            onClick={() => {
              void check(data).then(setVerdict);
            }}
          >
            {t("draw.check")}
          </button>
        </p>
        {verdict === "matches" && <Notice tone="ok" title={t("draw.matches")} />}
        {verdict === "differs" && <Notice tone="warn" title={t("draw.doesNotMatch")} />}
      </main>
    </PublicFrame>
  );
}
