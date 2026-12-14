import "@typespec/http";
import "@common-grants/core";
import "./models.tsp";
import "./routes.tsp";

using TypeSpec.Http;
using CommonGrants.Responses;
using GMS.Auth;
using GMS.Errors;
using GMS.HttpResponses;

// One funder shares one record with another funder. A share is not membership. Setup, a rubric
// and a docket need no consent. An application, its answers, a report or the applicant's documents
// need a live funder_share consent naming that applicant and the receiving funder.

namespace GMS.Models {
  union ShareObjectType {
    program: "program",
    competition: "competition",
    application: "application",
    award: "award",
    submission: "submission",
    docket: "docket",
    answer: "answer",
    document: "document",
  }

  union ShareRoleName {
    viewer: "viewer",
    commenter: "commenter",
    reviewer: "reviewer",
    editor: "editor",
  }

  union ShareAccess {
    open: "open",
    waiting: "waiting",
    revoked: "revoked",
    expired: "expired",
  }

  model ShareView {
    id: CommonGrants.Types.uuid;
    direction: "by_us" | "with_us";
    objectType: ShareObjectType;
    objectId: CommonGrants.Types.uuid;
    objectLabel: string;
    otherName: string;
    role: ShareRoleName;
    access: ShareAccess;
    asked: boolean;
    expiresAt: utcDateTime | null;
    revokedAt: utcDateTime | null;
  }

  model ShareList {
    shares: ShareView[];
  }

  model ShareInput {
    objectType: ShareObjectType;
    objectId: string;
    role: ShareRoleName;
    granteeWorkspaceId?: CommonGrants.Types.uuid;
    granteeEmail?: string;
    expiresAt?: utcDateTime;
  }

  model ShareCreated {
    ...ShareView;
    token?: string;
  }

  model AcceptShareInput {
    token: string;
    workspaceId: CommonGrants.Types.uuid;
  }

  model ReferInput {
    applicationId: string;
    granteeWorkspaceId: CommonGrants.Types.uuid;
  }

  model LinkAwardsInput {
    awardId: CommonGrants.Types.uuid;
    peerAwardId: CommonGrants.Types.uuid;
    peerWorkspaceId: CommonGrants.Types.uuid;
  }

  model LinkAwardsResult {
    shareId: CommonGrants.Types.uuid;
    peerShareId: CommonGrants.Types.uuid;
  }

  model AssignBorrowedInput {
    userId: CommonGrants.Types.uuid;
    stage?: string;
  }

  model ShareCommentInput {
    body: string;
  }
}

namespace GMS.Routes.Custom {
  @tag("Shares")
  namespace Shares {
    @get @route("/shares") @useAuth(GmsOAuth<["competitions:read"]> | UserSession)
    op list(): OkT<GMS.Models.ShareList> | AuthErrors;

    @post @route("/shares") @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op create(@body body: GMS.Models.ShareInput): CreatedT<GMS.Models.ShareCreated> | BadRequest | AuthErrors | Unprocessable | Conflict;

    @post @route("/shares/accept") @useAuth(UserSession)
    op accept(@body body: GMS.Models.AcceptShareInput): OkT<GMS.Models.ShareView> | BadRequest | AuthErrors;

    @post @route("/shares/refer") @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op refer(@body body: GMS.Models.ReferInput): CreatedT<GMS.Models.ShareCreated> | BadRequest | AuthErrors | Unprocessable;

    @post @route("/shares/link-awards") @useAuth(GmsOAuth<["awards:write"]> | UserSession)
    op linkAwards(@body body: GMS.Models.LinkAwardsInput): CreatedT<GMS.Models.LinkAwardsResult> | BadRequest | AuthErrors | Unprocessable;

    @get @route("/shares/{id}") @useAuth(GmsOAuth<["competitions:read"]> | UserSession)
    op read(@path id: CommonGrants.Types.uuid): OkT<GMS.Models.ShareView> | AuthErrors;

    @post @route("/shares/{id}/revoke") @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op revoke(@path id: CommonGrants.Types.uuid): OkT<GMS.Models.ShareView> | AuthErrors;

    @post @route("/shares/{id}/leave") @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op leave(@path id: CommonGrants.Types.uuid): OkT<GMS.Models.ShareView> | AuthErrors;

    @post @route("/shares/{id}/consent-request") @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op requestConsent(@path id: CommonGrants.Types.uuid): OkT<GMS.Models.ShareView> | AuthErrors;

    @post @route("/shares/{id}/consent") @useAuth(GmsOAuth<["applications:write"]> | UserSession)
    op grantConsent(@path id: CommonGrants.Types.uuid): OkT<{ consentId: CommonGrants.Types.uuid; access: "open" }> | AuthErrors;

    @post @route("/shares/{id}/copy") @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op copy(@path id: CommonGrants.Types.uuid): OkT<{ applicationsCopied: int32 }> | AuthErrors | Unprocessable;

    @post @route("/shares/{id}/assign-reviewer") @useAuth(GmsOAuth<["reviews:write"]> | UserSession)
    op assign(@path id: CommonGrants.Types.uuid, @body body: GMS.Models.AssignBorrowedInput): CreatedT<{ assignmentId: CommonGrants.Types.uuid }> | BadRequest | AuthErrors | Conflict;

    @post @route("/shares/{id}/comment") @useAuth(GmsOAuth<["competitions:read"]> | UserSession)
    op comment(@path id: CommonGrants.Types.uuid, @body body: GMS.Models.ShareCommentInput): CreatedT<{ threadId: CommonGrants.Types.uuid }> | BadRequest | AuthErrors;
  }
}
