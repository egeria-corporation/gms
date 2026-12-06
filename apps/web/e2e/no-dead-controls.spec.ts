// SPDX-License-Identifier: AGPL-3.0-only
// Every route the accessibility table opens, at a desktop width: no raw message key, no
// undefined / NaN / [object Object] / Invalid Date on the page, every disabled button says why,
// and nothing in main scrolls sideways except inside a scroller made for that (.tbl-wrap, .tabs).
// One case per test so a failure names the screen. If this pass is too slow for every pull
// request, keep the file and run it nightly; do not delete it.
import { expect, test, type Browser, type Page } from "@playwright/test";
import { ROUTES, type RouteCase } from "./a11y-routes.ts";

const DESKTOP = { width: 1440, height: 900 };

/** Paper-sized previews and the design boards do not reflow. docs/accessibility.md, "Known limits". */
const FIXED_LAYOUT = /^\/(preview|styleguide)\//;

async function openCase(browser: Browser, c: RouteCase): Promise<{ page: Page; close: () => Promise<void> }> {
  const context = await browser.newContext({ viewport: DESKTOP, colorScheme: "light" });
  if (c.who === "signed-out" || c.who === "guest-reviewer") {
    await context.addInitScript(() => {
      if (sessionStorage.getItem("gms.mock.session") === null) sessionStorage.setItem("gms.mock.session", "null");
    });
  }
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console error: ${m.text()}`);
  });
  await page.goto(c.path);
  await expect(page.locator("main, [role=main]").first()).toBeVisible();
  if (c.steps) await c.steps(page);
  await expect(page.locator(".loading, [aria-busy=true]")).toHaveCount(0);
  expect(problems, "no console or page errors").toEqual([]);
  return { page, close: () => context.close() };
}

for (const [pattern, cases] of Object.entries(ROUTES)) {
  cases.forEach((c, i) => {
    test(`dead controls: ${pattern} #${i + 1} (${c.who})`, async ({ browser }) => {
      const { page, close } = await openCase(browser, c);
      try {
        const found = await page.evaluate((fixed) => {
          const main = document.querySelector("main") ?? document.querySelector("[role=main]");
          if (!main) return { text: ["no main"], buttons: [] as string[], scroll: [] as string[] };
          const text: string[] = [];
          const key = /\b[a-z]\w*\.[a-z]\w*[A-Z]\w*\b/;
          const bad = /\b(?:undefined|NaN)\b|\[object Object\]|Invalid Date/;
          const walker = document.createTreeWalker(main, NodeFilter.SHOW_TEXT);
          let node: Node | null;
          while ((node = walker.nextNode())) {
            const el = node.parentElement;
            if (!el || el.closest("code, pre, script, style, #gms-announcer")) continue;
            if (typeof el.checkVisibility === "function" && !el.checkVisibility()) continue;
            const value = node.textContent ?? "";
            // A merge field (`{{award.startDate}}`) is the template's own text, not a missing catalog key.
            if (key.test(value) && !value.includes("{{")) text.push(`raw key: ${value.trim().slice(0, 160)}`);
            if (bad.test(value)) text.push(`bad value: ${value.trim().slice(0, 160)}`);
          }
          const buttons: string[] = [];
          for (const el of main.querySelectorAll<HTMLElement>("button, [role=button]")) {
            const disabled = el.matches(":disabled") || el.getAttribute("aria-disabled") === "true";
            if (!disabled) continue;
            if (typeof el.checkVisibility === "function" && !el.checkVisibility()) continue;
            const fieldset = el.closest("fieldset[disabled]");
            const ids = [el.getAttribute("aria-describedby") ?? "", fieldset?.getAttribute("aria-describedby") ?? ""].join(" ").split(/\s+/).filter(Boolean);
            const fromIds = ids
              .map((id) => document.getElementById(id)?.textContent?.trim() ?? "")
              .filter(Boolean)
              .join(" ");
            const described = fromIds || el.getAttribute("aria-description")?.trim() || el.getAttribute("title")?.trim() || "";
            if (!described) {
              const name = (el.getAttribute("aria-label") || el.textContent || el.tagName).trim().replace(/\s+/g, " ").slice(0, 80);
              buttons.push(name);
            }
          }
          const scroll: string[] = [];
          // An input's own text can scroll inside the field. That is not the page scrolling.
          // Flag only when main itself is wider than the viewport, and name what sticks out.
          if (!fixed && main.scrollWidth > main.clientWidth + 1) {
            const allow = ".tbl-wrap, .tabs, .panel-tabs, pre, code, .sr";
            const box = main.getBoundingClientRect();
            const seen = new Set<string>();
            for (const el of main.querySelectorAll<HTMLElement>("*")) {
              if (el.closest(allow)) continue;
              const r = el.getBoundingClientRect();
              if (r.width < 2 || r.height < 2) continue;
              if (r.right <= box.right + 2 && r.left >= box.left - 2) continue;
              const label = `${el.tagName.toLowerCase()}.${(el.className || "").toString().slice(0, 60)}`;
              if (seen.has(label)) continue;
              seen.add(label);
              scroll.push(label);
              if (scroll.length >= 6) break;
            }
            if (scroll.length === 0) scroll.push("main");
          }
          return { text, buttons, scroll };
        }, FIXED_LAYOUT.test(c.path));
        expect(found.text, page.url()).toEqual([]);
        expect(found.buttons, `${page.url()} disabled without a description`).toEqual([]);
        expect(found.scroll, `${page.url()} scrolls sideways outside a scroller`).toEqual([]);
      } finally {
        await close();
      }
    });
  });
}
