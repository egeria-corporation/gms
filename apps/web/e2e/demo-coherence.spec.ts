// SPDX-License-Identifier: AGPL-3.0-only
// The demo tells one story: one clock, one set of records, one signed-in person, and public
// awards that follow the listing switch.
import { expect, rail, shown, start, switchWorkspace, test } from "./helpers.ts";

test.describe("demo coherence", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });

  test("the dashboard, analytics and the applications list agree", async ({ app: page }) => {
    await start(page, "/w/riverbend");
    await expect(shown(page, /Apr 20, 2027/).first()).toBeVisible();
    const openStat = page.getByRole("link", { name: /Open applications/ });
    const openCount = (await openStat.locator(".stat-v").innerText()).trim();
    const health = page.locator(".bar-h").filter({ hasText: "Community Health 2027" });
    const committed = ((await health.innerText()).match(/\$[\d,]+ \/ \$[\d,]+/) ?? [""])[0];
    expect(committed).toMatch(/^\$/);

    await rail(page, "Analytics").click();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(shown(page, committed).first()).toBeVisible();

    await rail(page, "Applications").click();
    const table = page.getByRole("table", { name: "Applications" });
    await expect(table.locator(".bdg", { hasText: "Under review" }).first()).toBeVisible();
    const labels = (await table.locator(".bdg").allInnerTexts()).map((text) => text.trim());
    // A proposed decline keeps the application open; the status cell says so instead of "Submitted".
    const openLabels = new Set(["Submitted", "Screening", "Under review", "Decline proposed"]);
    expect(String(labels.filter((text) => openLabels.has(text)).length)).toBe(openCount);
  });

  test("Housing Stability shows the same range on the public page and in Find funding", async ({ app: page }) => {
    await start(page, "/f/riverbend");
    const card = page.getByRole("article").filter({ hasText: "Housing Stability" });
    const range = ((await card.innerText()).match(/\$25,000[^$]*\$100,000/) ?? [""])[0];
    expect(range).toMatch(/\$25,000/);
    await page.goto("/w/alder-creek/find");
    await expect(page.locator("main").first()).toBeVisible();
    await expect(shown(page, "Housing Stability").first()).toBeVisible();
    await expect(shown(page, range).first()).toBeVisible();
  });

  test("Dana is the signed-in person in each workspace", async ({ app: page }) => {
    await start(page, "/w/riverbend");
    const funderRail = page.getByRole("navigation", { name: "Funder workspace" });
    await expect(funderRail.getByText("Dana Ortiz")).toBeVisible();
    await expect(page.getByRole("link", { name: "Account: Dana Ortiz" })).toBeVisible();
    await switchWorkspace(page, "Cascade County Health Department");
    await expect(funderRail.getByText("Dana Ortiz")).toBeVisible();
    await switchWorkspace(page, "Alder Creek Family Services");
    const applicantRail = page.getByRole("navigation", { name: "Applicant workspace" });
    await expect(applicantRail.getByText("Dana Ortiz")).toBeVisible();
    await expect(applicantRail.getByText("Maria Santos")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Account: Dana Ortiz" })).toBeVisible();
  });

  test("a settled Passport payment keeps its history while the switch is off", async ({ app: page }) => {
    await start(page, "/w/riverbend/payments/in-flight");
    const harbor = page.getByRole("table", { name: "Settled payments" }).getByRole("row").filter({ hasText: "Harbor Light Shelter" });
    await expect(harbor).toContainText("Sent through Passport before payments through Passport were switched off");
    await expect(shown(page, "Payments through Passport are not switched on yet")).toBeVisible();
  });

  test("turning the switch on reads that same payment as Through Passport", async ({ app: page }) => {
    await start(page, "/w/riverbend");
    await page.evaluate(() => {
      (window as unknown as { __gmsLaunch: { config: { facilitatedPayments: boolean } } }).__gmsLaunch.config.facilitatedPayments = true;
    });
    await rail(page, "Payments").click();
    await page.getByRole("navigation", { name: "Payments views" }).getByRole("link", { name: /In flight/ }).click();
    const harbor = page.getByRole("table", { name: "Settled payments" }).getByRole("row").filter({ hasText: "Harbor Light Shelter" });
    await expect(harbor).toContainText("Through Passport");
    await expect(harbor).not.toContainText("switched off");
  });
});

test.describe("demo coherence in Spanish, dark scheme, phone width", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("the clock, the empty awards page and Dana's initials fit", async ({ app: page }) => {
    const baseURL = test.info().project.use.baseURL ?? "http://localhost:5179";
    await page.context().addCookies([{ name: "gms_lang", value: "es", url: baseURL }]);
    await start(page, "/w/riverbend");
    await expect(shown(page, /20 de abr de 2027/).first()).toBeVisible();
    await expect(shown(page, /abr/i).first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    await page.goto("/f/riverbend/awards");
    await expect(page.getByRole("heading", { name: "Todavía no hay subvenciones publicadas" })).toBeVisible();
    await page.goto("/w/alder-creek");
    await expect(page.getByRole("link", { name: "Cuenta: Dana Ortiz" })).toBeVisible();
  });
});
