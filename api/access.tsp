import "@typespec/http";
import "@common-grants/core";
import "./models.tsp";
import "./routes.tsp";

using TypeSpec.Http;
using CommonGrants.Responses;
using GMS.Models;
using GMS.Auth;
using GMS.Errors;
using GMS.HttpResponses;

// Who can see a call, and who can apply. See docs/access.md.
// A private call is 404 on public and protocol reads. An unlisted call stays out of lists and
// opens for anyone with the link. Inviting an organization is a person's action; an agent waits.

namespace GMS.Models {
  /** Who can see a program or a call. A call cannot be more visible than its program. */
  union Visibility {
    public: "public",
    unlisted: "unlisted",
    private: "private",
  }

  /** Who may start an application. A private call is invited. */
  union ApplyAccess {
    open: "open",
    invited: "invited",
  }

  model CompetitionInvitation {
    id: CommonGrants.Types.uuid;
    competitionId: string;
    email: string | null;
    applicantWorkspaceId: CommonGrants.Types.uuid | null;
    organizationName: string | null;
    status: "sent" | "accepted" | "revoked" | "expired";
    expiresAt: utcDateTime;
    sentCount: int32;
  }

  model CompetitionInviteRequest {
    email?: string;
    applicantWorkspaceId?: CommonGrants.Types.uuid;
    organizationName?: string;
    message?: string;
  }

  model CompetitionInviteAccept {
    token: string;
    workspaceId: CommonGrants.Types.uuid;
  }
}

namespace GMS.Routes.Custom {
  @tag("Competitions")
  namespace CompetitionInvitations {
    @summary("List invitations to apply")
    @get
    @route("/competitions/{id}/invitations")
    @useAuth(GmsOAuth<["competitions:read"]> | UserSession)
    op list(@path id: string): OkT<{ items: CompetitionInvitation[] }> | NotFound | AuthErrors;

    @summary("Invite an organization to apply")
    @post
    @route("/competitions/{id}/invitations")
    @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op invite(@path id: string, @body body: CompetitionInviteRequest): CreatedT<CompetitionInvitation> | Unprocessable | Conflict | AuthErrors;

    @summary("Revoke an invitation")
    @post
    @route("/competition-invitations/{id}/revoke")
    @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op revoke(@path id: string): OkT<CompetitionInvitation> | NotFound | Conflict | AuthErrors;
  }

  @tag("Applicant")
  namespace MyInvitations {
    @summary("Calls this workspace was invited to apply to")
    @get
    @route("/my/invitations")
    @useAuth(GmsOAuth<["applications:read"]> | UserSession)
    op list(): OkT<{ items: CompetitionInvitation[] }> | AuthErrors;

    @summary("Accept an invitation to apply")
    @post
    @route("/my/invitations/accept")
    @useAuth(UserSession)
    op accept(@body body: CompetitionInviteAccept): OkT<CompetitionInvitation> | NotFound | Conflict | AuthErrors;
  }
}
