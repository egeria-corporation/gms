// SPDX-License-Identifier: AGPL-3.0-only
// Invitations to apply, on the competition screen. Status is an icon and a label.
import { useState } from "react";
import { Ban, CircleCheck, Clock, Mail, MailPlus } from "lucide-react";
import { useApiMutation, useApiQuery } from "../../api/hooks.ts";
import type { CompetitionInvitation } from "../../api/types.ts";
import { ErrorBanner, Loading } from "../../components/ui.tsx";
import { t } from "./i18n.ts";

const ICONS = { sent: Mail, accepted: CircleCheck, revoked: Ban, expired: Clock } as const;

function Status({ status }: { status: CompetitionInvitation["status"] }) {
  const Icon = ICONS[status];
  return (
    <span className="row u-gap-sp-1">
      <Icon className="ic" aria-hidden="true" />
      <span>{status === "sent" ? t("access.status.sent") : status === "accepted" ? t("access.status.accepted") : status === "revoked" ? t("access.status.revoked") : t("access.status.expired")}</span>
    </span>
  );
}

export function Invitations({ competitionId }: { competitionId: string }) {
  const list = useApiQuery((api) => api.listCompetitionInvitations(competitionId), [competitionId]);
  const invite = useApiMutation((api, input: { email: string; organizationName: string }) => api.inviteToCompetition(competitionId, { email: input.email, ...(input.organizationName ? { organizationName: input.organizationName } : {}) }));
  const resend = useApiMutation((api, id: string) => api.resendCompetitionInvitation(id));
  const revoke = useApiMutation((api, id: string) => api.revokeCompetitionInvitation(id));
  const [email, setEmail] = useState("");
  const [organizationName, setOrganizationName] = useState("");
  const [problem, setProblem] = useState<string | null>(null);

  return (
    <section className="card" aria-labelledby="invitations-title">
      <div className="card-h">
        <h2 className="fs-md u-display-flex u-align-items-center u-gap-sp-2" id="invitations-title">
          <MailPlus className="ic" aria-hidden="true" />
          {t("access.invitations")}
        </h2>
      </div>
      <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
        {list.status === "loading" && <Loading label={t("access.invitations")} />}
        {list.status === "error" && <ErrorBanner error={list.error} onRetry={list.reload} />}
        {list.status === "ready" && list.data.length === 0 && <p className="muted">{t("access.noInvitations")}</p>}
        {list.status === "ready" && list.data.length > 0 && (
          <ul className="stack-10 u-list-style-none u-padding-0 u-margin-0">
            {list.data.map((row) => (
              <li key={row.id} className="row wrap u-gap-sp-3 u-align-items-center u-justify-content-space-between">
                <span>
                  <span className="b">{row.organizationName ?? row.email}</span>
                  {row.organizationName && row.email && <span className="muted small u-display-block">{row.email}</span>}
                </span>
                <Status status={row.status} />
                <span className="row u-gap-sp-2">
                  {row.status === "sent" && row.sentCount < 2 && (
                    <button
                      type="button"
                      className="btn btn-sm btn-secondary"
                      onClick={async () => {
                        if (await resend.run(row.id)) list.reload();
                      }}
                    >
                      {t("access.resend")}
                    </button>
                  )}
                  {row.status === "sent" && (
                    <button
                      type="button"
                      className="btn btn-sm btn-ghost"
                      onClick={async () => {
                        if (await revoke.run(row.id)) list.reload();
                      }}
                    >
                      {t("access.revoke")}
                    </button>
                  )}
                </span>
              </li>
            ))}
          </ul>
        )}
        <form
          className="u-display-flex u-flex-direction-column u-gap-sp-2"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!email.trim()) {
              setProblem(t("access.inviteEmail"));
              document.getElementById("invite-email")?.focus();
              return;
            }
            setProblem(null);
            const sent = await invite.run({ email: email.trim(), organizationName: organizationName.trim() });
            if (sent) {
              setEmail("");
              setOrganizationName("");
              list.reload();
            }
          }}
        >
          <label className="lbl" htmlFor="invite-email">
            {t("access.inviteEmail")}
          </label>
          <input id="invite-email" className="input" type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          <label className="lbl" htmlFor="invite-org">
            {t("access.organizationName")}
          </label>
          <input id="invite-org" className="input" value={organizationName} onChange={(e) => setOrganizationName(e.target.value)} />
          {problem && (
            <p className="small" role="alert" id="invite-problem">
              {problem}
            </p>
          )}
          <div>
            <button type="submit" className="btn btn-secondary" disabled={invite.state === "saving"} aria-describedby={invite.state === "saving" ? undefined : problem ? "invite-problem" : undefined}>
              {t("access.invite")}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
