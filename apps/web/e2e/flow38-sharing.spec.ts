// SPDX-License-Identifier: AGPL-3.0-only
import { expect, shown, start, test } from "./helpers.ts";

test("a funder asks the applicant and a borrowed reviewer saves a score", async ({ app: page }) => {
  await start(page, "/w/riverbend/sharing");
  await expect(shown(page, "River Health")).toBeVisible();
  await expect(shown(page, "Shared by us")).toBeVisible();
  await expect(shown(page, "Shared with us")).toBeVisible();
  await page.getByRole("button", { name: "Ask the applicant" }).click();
  await expect(shown(page, "Asked. Waiting for the applicant.")).toBeVisible();
  await page.getByLabel("Fit").fill("4");
  await page.getByRole("button", { name: "Save score" }).click();
  await expect(shown(page, "Score saved")).toBeVisible();
  await expect(page.getByRole("button", { name: "Revoke" }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Leave" })).toBeVisible();
});
