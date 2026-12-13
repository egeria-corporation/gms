// SPDX-License-Identifier: AGPL-3.0-only
// Heuristics for the twenty screens people open most, modeled on a design audit
// and not a copy of it. The product floor is 24px; the two homes and the reviewer
// queue are 44px on a phone. Tended and CLAUDE.md set those floors.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ROUTES, type RouteCase } from "./a11y-routes.ts";

const WIDTHS = [1440, 390] as const;

/** Pattern plus which person in that route's table. Twenty screens, not every route. */
const SCREENS: { pattern: keyof typeof ROUTES; index: number }[] = [
  { pattern: "/w/:ws", index: 0 },
  { pattern: "/w/:ws", index: 1 },
  { pattern: "/w/:ws", index: 2 },
  { pattern: "/w/:ws/applications", index: 0 },
  { pattern: "/w/:ws/applications/:appId", index: 0 },
  { pattern: "/w/:ws/applications/:appId/edit", index: 0 },
  { pattern: "/f/:handle/o/:slug", index: 0 },
  { pattern: "/w/:ws/analytics", index: 0 },
  { pattern: "/w/:ws/reviews/assign", index: 0 },
  { pattern: "/review/assignments", index: 0 },
  { pattern: "/review/score/:appId", index: 0 },
  { pattern: "/w/:ws/awards", index: 0 },
  { pattern: "/w/:ws/awards/:awardId", index: 0 },
  { pattern: "/w/:ws/payments", index: 0 },
  { pattern: "/w/:ws/payments/due", index: 0 },
  { pattern: "/w/:ws/approvals", index: 0 },
  { pattern: "/w/:ws/reporting", index: 0 },
  { pattern: "/w/:ws/programs", index: 0 },
  { pattern: "/w/:ws/opportunities", index: 0 },
  { pattern: "/w/:ws/grants", index: 0 },
];

function screenOf(entry: (typeof SCREENS)[number]): RouteCase {
  const cases = ROUTES[entry.pattern];
  const found = cases?.[entry.index];
  if (!found) throw new Error(`${entry.pattern} #${entry.index} is not in the route table`);
  return found;
}

async function openScreen(browser: Browser, route: RouteCase, width: number): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({ viewport: { width, height: width < 500 ? 844 : 900 } });
  if (route.who === "signed-out" || route.who === "guest-reviewer") {
    await context.addInitScript(() => {
      if (sessionStorage.getItem("gms.mock.session") === null) sessionStorage.setItem("gms.mock.session", "null");
    });
  }
  const page = await context.newPage();
  await page.goto(route.path);
  await expect(page.locator("main, [role=main]").first()).toBeVisible();
  if (route.steps) await route.steps(page);
  await expect(page.locator(".loading, [aria-busy=true]")).toHaveCount(0);
  return { page, close: () => context.close() };
}

/** Overflow, names, color-only status, and the touch floor, measured in the page. */
async function measure(page: Page, phone: boolean): Promise<string[]> {
  return page.evaluate((isPhone) => {
    const problems: string[] = [];
    const doc = document.documentElement;
    const extra = doc.scrollWidth - doc.clientWidth;
    if (extra > 1) problems.push(`page scrolls sideways by ${extra}px`);
    const unnamed = [...document.querySelectorAll("main button, main a[href], [role=main] button, [role=main] a[href]")].filter((el) => {
      const node = el as HTMLElement;
      if (node.getClientRects().length === 0) return false;
      const label = node.getAttribute("aria-label") || node.getAttribute("title") || "";
      const text = (node.textContent || "").replace(/\s+/g, " ").trim();
      return !label && !text && !node.getAttribute("aria-labelledby");
    });
    if (unnamed.length) problems.push(`${unnamed.length} controls have no name`);
    const colorOnly = [...document.querySelectorAll(".bdg")].filter((el) => {
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      return text.length === 0 && !el.querySelector("svg");
    });
    if (colorOnly.length) problems.push(`${colorOnly.length} status badges have no icon and no label`);
    // The 24px floor is the button component. Sort headers and the demo banner are
    // text controls the product does not size to that floor.
    const tooSmall = [...document.querySelectorAll(".btn, .iconbtn")].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (r.width < 24 || r.height < 24);
    });
    if (tooSmall.length) problems.push(`${tooSmall.length} buttons are under the 24px floor`);
    if (isPhone) {
      const homes = [...document.querySelectorAll(".today-page .ph .btn, .today-board .btn, .today-board summary, .review-q .btn, .phone-home .btn, .phone-home a.small")].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.width < 44 || r.height < 44);
      });
      if (homes.length) problems.push(`${homes.length} home controls are under 44px on a phone`);
    }
    return problems;
  }, phone);
}

/** Tab moves focus onto a control that shows an outline or a shadow. */
async function focusShows(page: Page): Promise<boolean> {
  let saw = false;
  for (let n = 0; n < 8; n += 1) {
    await page.keyboard.press("Tab");
    const visible = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body || el === document.documentElement) return null;
      const style = getComputedStyle(el);
      const outline = style.outlineStyle !== "none" && Number.parseFloat(style.outlineWidth) > 0;
      return outline || style.boxShadow !== "none";
    });
    if (visible === null) continue;
    saw = true;
    if (visible) return true;
  }
  return !saw;
}

for (const entry of SCREENS) {
  const route = screenOf(entry);
  test(`heuristics: ${entry.pattern} #${entry.index + 1} (${route.who})`, async ({ browser }) => {
    for (const width of WIDTHS) {
      const { page, close } = await openScreen(browser, route, width);
      try {
        const problems = await measure(page, width <= 720);
        if (!(await focusShows(page))) problems.push("tabbing reached a control with no focus indicator");
        expect(problems, `${route.path} at ${width}px`).toEqual([]);
      } finally {
        await close();
      }
    }
  });
}
