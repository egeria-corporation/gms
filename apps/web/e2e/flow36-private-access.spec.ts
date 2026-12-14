// SPDX-License-Identifier: AGPL-3.0-only
// A funder invites an organization to a private call. The organization accepts the invitation
// and starts the application.
import type { Page } from "@playwright/test";
import { expect, shown, start, test } from "./helpers.ts";

async function go(page: Page, path: string) {
  await page.evaluate((to) => {
    window.history.pushState({}, "", to);
    window.dispatchEvent(new PopStateEvent("popstate"));
  }, path);
}

test("invite an organization, accept, and start the application", async ({ app: page }) => {
  await start(page, "/w/riverbend/competitions/cmp_60000000-0000-7000-8000-000000000005");
  await expect(page.getByRole("heading", { name: "Invitations" })).toBeVisible();
  await expect(shown(page, "Alder Creek Family Services").first()).toBeVisible();

  await page.getByLabel("Email address").fill("maria.santos@aldercreek.example");
  await page.getByLabel("Organization name").fill("Northwind Clinic");
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(shown(page, "Northwind Clinic")).toBeVisible();
  await expect(shown(page, "Sent").first()).toBeVisible();

  await go(page, "/invitations/competition?token=gms_cvi_mockprivatecallinvitationtoken000000000000");
  await expect(page.getByRole("heading", { name: "Invited to apply" })).toBeVisible();
  await page.getByRole("button", { name: "Accept invitation" }).click();
  await expect(shown(page, "Accepted. You can start the application.")).toBeVisible();
  await page.getByRole("button", { name: "Start application" }).click();
  await page.waitForURL(/\/w\/alder-creek\/applications\/.+\/edit/);
  await expect(page.getByRole("heading", { name: "Valley partners call" })).toBeVisible();
});
