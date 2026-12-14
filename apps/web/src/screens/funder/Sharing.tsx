// SPDX-License-Identifier: AGPL-3.0-only
// Records this funder has shared, and records shared with this funder. Revoke ends one we gave.
// Leave ends one we received. Neither makes the other funder a member.
import { useState } from "react";
import { Ban, Check, Clock, LogOut, Share2 } from "lucide-react";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import type { ShareAccess, ShareView } from "../../api/shares.ts";
import { useWorkspace } from "../../app/workspace.tsx";
import { FunderShell } from "../../components/shells.tsx";
import { EmptyState, ErrorBanner, Field, Loading, Notice, PageHeader } from "../../components/ui.tsx";
import { t, useFunderMessages } from "./i18n.ts";

const ACCESS: Record<ShareAccess, { icon: typeof Check }> = {
  open: { icon: Check },
  waiting: { icon: Clock },
  revoked: { icon: Ban },
  expired: { icon: Clock },
};

function accessText(access: ShareAccess): string {
  if (access === "open") return t("sharing.open");
  if (access === "waiting") return t("sharing.waiting");
  if (access === "revoked") return t("sharing.revoked");
  return t("sharing.expired");
}

function AccessLabel({ access }: { access: ShareAccess }) {
  const Icon = ACCESS[access].icon;
  return (
    <span className="row">
      <Icon className="ic" aria-hidden="true" />
      {accessText(access)}
    </span>
  );
}

function roleLabel(role: string): string {
  if (role === "viewer") return t("sharing.role.viewer");
  if (role === "commenter") return t("sharing.role.commenter");
  if (role === "reviewer") return t("sharing.role.reviewer");
  if (role === "editor") return t("sharing.role.editor");
  return role;
}

function ShareRow({ share, onChange }: { share: ShareView; onChange: () => void }) {
  const ask = useApiMutation((api, id: string) => api.requestShareConsent(id));
  const revoke = useApiMutation((api, id: string) => api.revokeShare(id));
  const leave = useApiMutation((api, id: string) => api.leaveShare(id));
  const score = useApiMutation((api, id: string, criterion: string, value: number) => api.scoreSharedReview(id, criterion, value));
  const [value, setValue] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const live = share.access === "open" || share.access === "waiting";
  return (
    <li className="card">
      <div className="card-h">
        <div>
          <div className="b">{share.objectLabel}</div>
          <div className="small muted">
            {share.otherName} · {roleLabel(share.role)}
          </div>
        </div>
        <AccessLabel access={share.access} />
      </div>
      <div className="row">
        {share.direction === "by_us" && live && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              void revoke.run(share.id).then((saved) => {
                if (saved) onChange();
              });
            }}
          >
            <Ban className="ic" aria-hidden="true" />
            {t("sharing.revoke")}
          </button>
        )}
        {share.direction === "with_us" && live && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              void leave.run(share.id).then((saved) => {
                if (saved) onChange();
              });
            }}
          >
            <LogOut className="ic" aria-hidden="true" />
            {t("sharing.leave")}
          </button>
        )}
        {share.direction === "by_us" && share.access === "waiting" && share.objectType === "application" && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              void ask.run(share.id).then((saved) => {
                if (saved) setNote(t("sharing.asked"));
              });
            }}
          >
            {t("sharing.ask")}
          </button>
        )}
      </div>
      {note && <Notice tone="ok" title={note} />}
      {share.review && share.access === "open" && (
        <form
          className="stack"
          onSubmit={(e) => {
            e.preventDefault();
            const n = Number(value);
            if (!value.trim() || Number.isNaN(n)) {
              setNote(t("sharing.scoreRequired"));
              return;
            }
            const review = share.review;
            if (!review) return;
            void score.run(review.assignmentId, review.criterion, n).then((saved) => {
              if (saved) setNote(t("sharing.scored"));
            });
          }}
        >
          <Field id={`score-${share.id}`} label={share.review.criterion}>
            <input id={`score-${share.id}`} className="input" inputMode="numeric" value={value} onChange={(e) => setValue(e.target.value)} />
          </Field>
          <button type="submit" className="btn btn-primary">
            {t("sharing.score")}
          </button>
        </form>
      )}
    </li>
  );
}

function Column({ title, headingId, rows, onChange }: { title: string; headingId: string; rows: ShareView[]; onChange: () => void }) {
  return (
    <section className="stack" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      {rows.length === 0 ? (
        <EmptyState icon={Share2} title={t("sharing.empty")} />
      ) : (
        <ul className="stack">
          {rows.map((share) => (
            <ShareRow key={share.id} share={share} onChange={onChange} />
          ))}
        </ul>
      )}
    </section>
  );
}

export function Sharing() {
  useFunderMessages();
  const ws = useWorkspace("funder");
  const data = useApiQuery((api) => api.listShares(), [ws.id]);
  const shares = data.status === "ready" ? data.data.shares : [];
  return (
    <FunderShell active="Sharing">
      <title>{t("sharing.title")}</title>
      <main className="main">
        <PageHeader title={t("sharing.title")} meta={<span>{t("sharing.lede")}</span>} />
        {data.status === "loading" && <Loading label={t("sharing.loading")} />}
        {data.status === "error" && <ErrorBanner error={data.error} />}
        {data.status === "ready" && (
          <div className="stack">
            <Column headingId="shared-by-us" title={t("sharing.byUs")} rows={shares.filter((s) => s.direction === "by_us")} onChange={data.reload} />
            <Column headingId="shared-with-us" title={t("sharing.withUs")} rows={shares.filter((s) => s.direction === "with_us")} onChange={data.reload} />
          </div>
        )}
      </main>
    </FunderShell>
  );
}

export default Sharing;
