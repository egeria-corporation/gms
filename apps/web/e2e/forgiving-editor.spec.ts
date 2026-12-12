// SPDX-License-Identifier: AGPL-3.0-only
// The submit button stays available. A failed submit focuses a summary whose links open the field,
// a corrected amount clears its message, and a money field accepts the four spellings of $150,000.
import { expect, start, test } from "./helpers.ts";

const EDIT = "/w/alder-creek/applications/app_90000000-0000-7000-8000-000000000001/edit";

test.describe("forgiving editor", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });

  test("focuses the error summary, clears a corrected amount, and accepts four spellings", async ({ app: page }) => {
    await start(page, EDIT);
    await page.getByRole("button", { name: "Review and submit" }).click();
    const submit = page.getByRole("button", { name: "Submit application" });
    await expect(submit).toBeEnabled();
    await submit.click();
    const summary = page.locator("#submit-errors");
    await expect(summary).toBeFocused();
    await summary.getByRole("link").first().click();
    await expect(page.locator("#submit-errors")).toHaveCount(0);
    await expect(page.locator(":focus")).toHaveCount(1);

    const over = page.getByRole("alert").filter({ hasText: "exceeds the requested amount" });
    await expect(over.first()).toBeVisible();
    const indirect = page.getByRole("textbox", { name: "Amount for Indirect" });
    await indirect.fill("15000");
    await indirect.blur();
    await expect(over).toHaveCount(0);

    const amount = page.getByRole("textbox", { name: "Requested amount" });
    for (const spelling of ["150k", "$150,000", "150,000", "150000"]) {
      await amount.fill(spelling);
      await amount.blur();
      await expect(amount).toHaveValue("$150,000");
    }
  });
});
