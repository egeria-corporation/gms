// SPDX-License-Identifier: AGPL-3.0-only
// The activities answer is stored as HTML. The editor shows the words, and bold survives leaving
// the page and coming back (the mock keeps state until a reload).
import { expect, start, test } from "./helpers.ts";

const EDIT = "/w/alder-creek/applications/app_90000000-0000-7000-8000-000000000001/edit";

test.describe("rich text answer", () => {
  test.use({ viewport: { width: 1440, height: 900 }, colorScheme: "light" });

  test("shows words rather than tags, and keeps a bold word after leaving the editor", async ({ app: page }) => {
    await start(page, EDIT);
    const field = page.getByRole("textbox", { name: /Describe the main activities/ });
    await expect(field).toBeVisible();
    await expect(field).not.toContainText("<");
    await expect(field).not.toContainText(">");
    await expect(field.locator("strong")).toHaveText("scheduling");

    await field.evaluate((el) => {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
      let node = walker.nextNode();
      while (node) {
        const text = node.textContent ?? "";
        const at = text.indexOf("navigators");
        if (at >= 0) {
          const range = document.createRange();
          range.setStart(node, at);
          range.setEnd(node, at + "navigators".length);
          const selection = window.getSelection();
          selection?.removeAllRanges();
          selection?.addRange(range);
          return;
        }
        node = walker.nextNode();
      }
      throw new Error("navigators was not in the field");
    });
    await page.getByRole("button", { name: "Bold" }).click();
    await expect(field.locator("strong, b", { hasText: "navigators" })).toBeVisible();
    // "All changes saved" is the idle line. A save that landed says "Saved …".
    await expect(page.getByRole("status").filter({ hasText: /^Saved / })).toBeVisible();

    await page.getByRole("navigation", { name: "Applicant workspace" }).getByRole("link", { name: "Dashboard", exact: true }).click();
    await page.getByRole("link", { name: /Mobile Health Navigation/ }).first().click();
    const again = page.getByRole("textbox", { name: /Describe the main activities/ });
    await expect(again.locator("strong, b", { hasText: "navigators" })).toBeVisible();
    const stored = await again.evaluate((el) => el.innerHTML);
    expect(stored).toMatch(/<(strong|b)>navigators<\/\1>/);
    expect(stored).not.toContain("<script");
  });
});

test.describe("rich text in Spanish, dark scheme", () => {
  test.use({ viewport: { width: 390, height: 844 }, colorScheme: "dark" });

  test("the toolbar is in Spanish and the field still shows words", async ({ app: page }) => {
    const baseURL = test.info().project.use.baseURL ?? "http://localhost:5179";
    await page.context().addCookies([{ name: "gms_lang", value: "es", url: baseURL }]);
    await start(page, EDIT);
    const field = page.getByRole("textbox", { name: /Describe the main activities|Describa las actividades/ });
    await expect(field).toBeVisible();
    await expect(field).not.toContainText("<");
    await expect(page.getByRole("button", { name: "Negrita" })).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(1);
  });
});
