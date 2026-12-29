// SPDX-License-Identifier: AGPL-3.0-only
// Three applications, screened from the keyboard: j and k move, Enter opens, Esc closes.
import { expect, start, test } from "./helpers.ts";

test("screen three applications from the keyboard", async ({ app: page }) => {
  await start(page, "/w/riverbend/applications");
  await expect(page.getByRole("table", { name: "Applications" })).toBeVisible();
  const seen: string[] = [];
  for (let n = 0; n < 3; n += 1) {
    await page.keyboard.press("j");
    await page.keyboard.press("Enter");
    const heading = page.locator("#peek-title");
    await expect(heading).toBeFocused();
    const title = (await heading.textContent())?.trim() ?? "";
    expect(title.length).toBeGreaterThan(0);
    expect(seen).not.toContain(title);
    seen.push(title);
    await page.keyboard.press("Escape");
    await expect(heading).toHaveCount(0);
  }
  expect(seen).toHaveLength(3);
});
