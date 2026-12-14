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

// A lottery on a competition stage. Rules lock when the stage opens. The draw runs once and
// proposes draft decisions. The public check carries no organization names.

namespace GMS.Models {
  union SelectionMethod {
    review: "review",
    lottery: "lottery",
    reviewThenLottery: "review_then_lottery",
    lotteryThenReview: "lottery_then_review",
  }

  model SelectionRules {
    method: SelectionMethod;
    slots?: int32;
    budgetMinor?: int64;
    alternates?: int32;
  }

  model SelectionRulesView {
    stage: string;
    method: SelectionMethod;
    locked: boolean;
    commit?: string;
    beaconRound?: int64;
  }

  model SaveSelection {
    stage: string;
    selection: SelectionRules;
  }

  model RunDraw {
    stage: string;
    confirmedIds?: string[];
  }
}

namespace GMS.Routes.Custom {
  @tag("Selection")
  namespace Selection {
    @get @route("/competitions/{id}/selection") @useAuth(GmsOAuth<["competitions:read"]> | UserSession)
    op getRules(@path id: string, @query stage: string): OkT<SelectionRulesView> | AuthErrors | NotFound;

    @put @route("/competitions/{id}/selection") @useAuth(GmsOAuth<["competitions:write"]> | UserSession)
    op saveRules(@path id: string, @body body: SaveSelection): OkT<SelectionRulesView> | BadRequest | AuthErrors | NotFound | Conflict | Unprocessable;

    @get @route("/competitions/{id}/pool") @useAuth(GmsOAuth<["competitions:read"]> | UserSession)
    op previewPool(@path id: string, @query stage: string): OkT<SelectionRulesView> | AuthErrors | NotFound;

    @post @route("/competitions/{id}/draw") @useAuth(GmsOAuth<["decisions:write"]> | UserSession)
    op runDraw(@path id: string, @body body: RunDraw): OkT<SelectionRulesView> | BadRequest | AuthErrors | NotFound | Conflict;

    @get @route("/competitions/{id}/draw") @useAuth(GmsOAuth<["competitions:read"]> | UserSession)
    op getDraw(@path id: string, @query stage: string): OkT<SelectionRulesView> | AuthErrors | NotFound;
  }
}

namespace GMS.Routes.Infrastructure {
  /** The public lottery check. No organization names. A signed-in applicant also hears their own place. */
  @get @route("/gms/public/funders/{handle}/opportunities/{slug}/draw")
  op publicDraw(@path handle: string, @path slug: string, @query stage?: string): OkT<SelectionRulesView> | NotFound;
}
