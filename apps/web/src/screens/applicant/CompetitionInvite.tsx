// SPDX-License-Identifier: AGPL-3.0-only
// The link in an invitation email (`/invitations/competition?token=…`). Accepting binds it to the
// applicant workspace this person admins. Starting uses the same apply path as any other call.
import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { Mail } from "lucide-react";
import { useApiQuery } from "../../api/hooks.ts";
import { useApplicantMutation, useApplicantQuery } from "../../api/applicantHooks.ts";
import { ErrorBanner, Loading, Notice } from "../../components/ui.tsx";
import { t, useApplicantText } from "./i18n.ts";

export default function CompetitionInvite() {
  useApplicantText();
  const [params] = useSearchParams();
  const token = params.get("token") ?? "";
  const navigate = useNavigate();
  const me = useApiQuery((api) => api.me(), []);
  const workspace = me.status === "ready" ? me.data.workspaces.find((w) => w.kind === "applicant") : undefined;
  const lookup = useApplicantQuery((api) => api.lookupCompetitionInvitation(token), [token]);
  const accept = useApplicantMutation((api) => api.acceptCompetitionInvitation({ token, workspaceId: workspace?.id ?? "" }));
  const start = useApplicantMutation((api, competitionId: string) => api.startApplication(competitionId));
  const [acceptedId, setAcceptedId] = useState<string | null>(null);

  const ready = token && lookup.status === "ready" ? lookup.data : null;
  const accepted = ready?.status === "accepted" || acceptedId !== null;

  return (
    <div className="gms gms-frame u-align-items-center u-justify-content-center">
      <title>{t("access.invitedToApply")}</title>
      <main className="card u-max-width-480">
        <div className="card-b u-display-flex u-flex-direction-column u-gap-sp-3">
          <h1 className="fs-xl u-display-flex u-align-items-center u-gap-sp-2">
            <Mail className="ic" aria-hidden="true" />
            {t("access.invitedToApply")}
          </h1>
          {!token && <Notice tone="neu" title={t("access.invalidLink")} />}
          {token && (lookup.status === "loading" || me.status === "loading") && <Loading label={t("access.invitedToApply")} />}
          {token && lookup.status === "error" && <ErrorBanner error={lookup.error} onRetry={lookup.reload} title={t("access.invalidLink")} />}
          {ready && (
            <>
              <p>{t("access.invitedBy", { funder: ready.funderName, call: ready.callTitle })}</p>
              {accepted ? (
                <>
                  <p className="row u-gap-sp-2">
                    <Mail className="ic" aria-hidden="true" />
                    {t("access.accepted")}
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={async () => {
                      const id = acceptedId ?? ready.competitionId;
                      const application = await start.run(id);
                      if (application && workspace) navigate(`/w/${workspace.handle}/applications/${application.id}/edit`);
                    }}
                  >
                    {t("access.start")}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!workspace}
                  aria-describedby={workspace ? undefined : "invite-workspace"}
                  onClick={async () => {
                    const row = await accept.run();
                    if (row) setAcceptedId(row.competitionId);
                  }}
                >
                  {t("access.accept")}
                </button>
              )}
              {!workspace && me.status === "ready" && (
                <p id="invite-workspace" className="small muted">
                  {t("access.invalidLink")}
                </p>
              )}
            </>
          )}
          <Link to="/workspaces">{t("joinDraft.goToYourWorkspaces")}</Link>
        </div>
      </main>
    </div>
  );
}
