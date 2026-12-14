// SPDX-License-Identifier: AGPL-3.0-only
// A finished fixture draw. Check this draw re-runs the same steps in the browser and reads Matches.
import { expect, shown, start, test } from "./helpers.ts";

test("a visitor checks a finished draw", async ({ app: page }) => {
  await start(page, "/f/riverbend/o/community-health-2027/draw");
  await page.getByRole("button", { name: "Check this draw" }).click();
  await expect(shown(page, "Matches", { exact: true })).toBeVisible();
});
