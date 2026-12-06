// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from "vitest";
import { t } from "../src/screens/funder/i18n.ts";

describe("counts that name a thing", () => {
  it("uses one review when only one score is in", () => {
    expect(t("funderApplications.meanOfSubmittedReviews", { n: 1 })).toBe("Mean of 1 submitted review");
    expect(t("funderApplications.meanOfSubmittedReviews", { n: 2 })).toBe("Mean of 2 submitted reviews");
  });
});
