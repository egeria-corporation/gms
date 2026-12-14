import "@typespec/http";
import "@common-grants/core";
import "./models.tsp";
import "./routes.tsp";

using TypeSpec.Http;
using CommonGrants.Responses;
using GMS.Auth;
using GMS.Errors;
using GMS.HttpResponses;

// An applicant invites another organization onto one application, names partners, and asks a
// fiscal sponsor to approve. The invitation is a share the applicant owns. It is not membership.

namespace GMS.Models {
  model CollaboratorView {
    id: CommonGrants.Types.uuid;
    name: string;
    role: string;
  }

  model PartnerView {
    name: string;
    role: string;
    status: string;
    budgetShareMinor: int64 | null;
    verified: boolean;
  }

  model SponsorView {
    projectName: string;
    sponsorName: string;
    description: string;
    approved: boolean;
  }

  model CoalitionView {
    id: string;
    collaborators: CollaboratorView[];
    partners: PartnerView[];
    sponsor: SponsorView | null;
    lastEdit: { path: string; editorName: string } | null;
  }

  model InviteCollaboratorInput {
    granteeWorkspaceId: CommonGrants.Types.uuid;
    role: "editor" | "commenter";
  }

  model AddPartnerInput {
    partnerWorkspaceId?: CommonGrants.Types.uuid;
    name?: string;
    email?: string;
    role: "co_lead" | "partner" | "subrecipient";
    budgetShareMinor?: int64;
  }

  model ConfirmPartnerInput {
    accept?: boolean;
  }

  model SetSponsorInput {
    sponsorWorkspaceId: CommonGrants.Types.uuid;
    name: string;
    description?: string;
    contactEmail: string;
  }

  model SharedReportInput {
    targets: { requirementId: CommonGrants.Types.uuid; addendum?: unknown }[];
  }

  model CopySharedInput {
    shareId: CommonGrants.Types.uuid;
  }
}

namespace GMS.Routes.Custom {
  @tag("Applicant collaboration")
  namespace ApplicantCollaboration {
    @get @route("/applications/{id}/coalition") @useAuth(GmsOAuth<["applications:read"]> | UserSession)
    op coalition(@path id: CommonGrants.Types.uuid): OkT<GMS.Models.CoalitionView> | AuthErrors;

    @post @route("/applications/{id}/collaborators") @useAuth(GmsOAuth<["applications:write"]> | UserSession)
    op invite(@path id: CommonGrants.Types.uuid, @body body: GMS.Models.InviteCollaboratorInput): CreatedT<GMS.Models.CollaboratorView> | BadRequest | AuthErrors;

    @post @route("/applications/{id}/partners") @useAuth(GmsOAuth<["applications:write"]> | UserSession)
    op addPartner(@path id: CommonGrants.Types.uuid, @body body: GMS.Models.AddPartnerInput): CreatedT<GMS.Models.PartnerView> | BadRequest | AuthErrors;

    @post @route("/applications/{id}/partners/{partnerId}/confirm") @useAuth(GmsOAuth<["applications:write"]> | UserSession)
    op confirm(@path id: CommonGrants.Types.uuid, @path partnerId: CommonGrants.Types.uuid, @body body: GMS.Models.ConfirmPartnerInput): OkT<GMS.Models.PartnerView> | BadRequest | AuthErrors;

    @post @route("/applications/{id}/sponsor") @useAuth(GmsOAuth<["applications:write"]> | UserSession)
    op setSponsor(@path id: CommonGrants.Types.uuid, @body body: GMS.Models.SetSponsorInput): CreatedT<GMS.Models.SponsorView> | BadRequest | AuthErrors | Conflict;

    @post @route("/applications/{id}/sponsor/approve") @useAuth(GmsOAuth<["applications:write"]> | UserSession)
    op approveSponsor(@path id: CommonGrants.Types.uuid): OkT<GMS.Models.SponsorView> | AuthErrors;

    @post @route("/submissions/{id}/share-report") @useAuth(GmsOAuth<["requirements:write"]> | UserSession)
    op shareReport(@path id: CommonGrants.Types.uuid, @body body: GMS.Models.SharedReportInput): CreatedT<{ sent: unknown[] }> | BadRequest | AuthErrors;

    @post @route("/library/copies") @useAuth(GmsOAuth<["library:write"]> | UserSession)
    op copyShared(@body body: GMS.Models.CopySharedInput): CreatedT<{ kind: string; id: CommonGrants.Types.uuid }> | BadRequest | AuthErrors | Unprocessable;
  }
}
