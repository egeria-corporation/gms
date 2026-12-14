// SPDX-License-Identifier: AGPL-3.0-only
import { expect, shown, start, test } from "./helpers.ts";

test("a coalition application shows an unconfirmed partner and the sponsor can approve", async ({ app: page }) => {
  await start(page, "/w/alder-creek/applications/app_90000000-0000-7000-8000-000000000001/coalition");
  await expect(shown(page, "Sponsored project of Harbor Light")).toBeVisible();
  await expect(shown(page, "Not confirmed")).toBeVisible();
  await expect(shown(page, "Waiting for the sponsor")).toBeVisible();
  await page.getByRole("textbox", { name: "Project summary" }).fill("A clinic van for the valley");
  await page.getByRole("button", { name: "Save this summary" }).click();
  await expect(shown(page, "Last edited by you")).toBeVisible();
  await page.getByRole("button", { name: "Approve as sponsor" }).click();
  await expect(shown(page, "Sponsor approved")).toBeVisible();
});
