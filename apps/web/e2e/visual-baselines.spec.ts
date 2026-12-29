// SPDX-License-Identifier: AGPL-3.0-only
// Visual baselines for the Tended screens, in mock mode. Three projects (playwright.config.ts):
// 1440×900, 390×844, and 1440×900 with reduced motion. deviceScaleFactor is 1 in every project.
// The clock is frozen so "due in N days" does not move the picture. Axe runs on the same pages.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { dismissMoment } from "./helpers.ts";

const require = createRequire(import.meta.url);
const AXE = require.resolve("axe-core/axe.min.js");
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];
/**
 * The GitHub runner rasterizes the webfonts a pixel or two differently from the machine that
 * recorded these baselines, which also moves the page height by that much. A missing or shifted
 * section is larger than either allowance.
 */
const RASTER_SLACK_PX = 4;
const RASTER_RATIO = 0.02;

/** PNG IHDR height. The baseline is the height the runner has to meet. */
function pngHeight(file: string): number | null {
  try {
    const buf = readFileSync(file);
    if (buf.length < 24 || buf[0] !== 0x89) return null;
    return buf.readUInt32BE(20);
  } catch {
    return null;
  }
}

async function matchBaseline(page: Page, testInfo: TestInfo, name: string): Promise<void> {
  const expectedHeight = pngHeight(testInfo.snapshotPath(`${name}.png`));
  if (expectedHeight !== null) {
    const actualHeight = await page.evaluate(() => document.documentElement.scrollHeight);
    expect(Math.abs(actualHeight - expectedHeight), `${name} page height`).toBeLessThanOrEqual(RASTER_SLACK_PX);
    await page.evaluate((height) => {
      document.documentElement.style.minHeight = `${height}px`;
      document.documentElement.style.maxHeight = `${height}px`;
      document.documentElement.style.overflow = "hidden";
    }, expectedHeight);
  }
  await expect(page).toHaveScreenshot(`${name}.png`, {
    fullPage: true,
    animations: "disabled",
    caret: "hide",
    scale: "css",
    maxDiffPixelRatio: RASTER_RATIO,
  });
}

const SCREENS = [
  { name: "funder-today", path: "/w/riverbend" },
  { name: "applicant-next-up", path: "/w/alder-creek" },
  { name: "applications-queue", path: "/w/riverbend/applications" },
  { name: "editor", path: "/w/alder-creek/applications/app_90000000-0000-7000-8000-000000000001/edit" },
  { name: "reviewer-assignments", path: "/review/assignments" },
  { name: "public-funder", path: "/f/riverbend", signedOut: true },
] as const;

/** Holds Date at 2026-12-05 20:00 UTC. Timers stay real so the page can finish loading. */
async function freezeClock(page: Page): Promise<void> {
  await page.addInitScript(`
    const fixed = Date.parse("2026-12-05T20:00:00.000Z");
    const Native = Date;
    function Frozen(...args) {
      return args.length === 0 ? new Native(fixed) : new Native(...args);
    }
    Frozen.now = () => fixed;
    Frozen.parse = Native.parse;
    Frozen.UTC = Native.UTC;
    Frozen.prototype = Native.prototype;
    window.Date = Frozen;
  `);
}

async function axeViolations(page: Page): Promise<string[]> {
  await page.addScriptTag({ path: AXE });
  return page.evaluate(async (tags) => {
    const axe = (window as unknown as { axe: { run: (c: Document, o: object) => Promise<{ violations: { id: string; impact: string; nodes: { html: string }[] }[] }> } }).axe;
    const result = await axe.run(document, { runOnly: { type: "tag", values: tags } });
    return result.violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.html.slice(0, 140)).join(" | ")}`);
  }, WCAG_TAGS);
}

for (const screen of SCREENS) {
  test(screen.name, async ({ page }, testInfo) => {
    const problems: string[] = [];
    page.on("pageerror", (e) => problems.push(`page error: ${e.message}`));
    page.on("console", (m) => {
      if (m.type() === "error") problems.push(`console error: ${m.text()}`);
    });
    await freezeClock(page);
    if ("signedOut" in screen) {
      await page.addInitScript(() => {
        sessionStorage.setItem("gms.mock.session", "null");
      });
    }
    await page.goto(screen.path);
    await expect(page.locator("main, [role=main]").first()).toBeVisible();
    await page.waitForLoadState("networkidle");
    await expect(page.locator(".loading, [aria-busy=true]")).toHaveCount(0);
    await dismissMoment(page);
    await page.evaluate(() => document.fonts.ready);
    // The count-up finishes in 320ms. A settled number is what the baseline records.
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      const el = document.activeElement;
      if (el instanceof HTMLElement) el.blur();
    });
    expect(await axeViolations(page), `${screen.name} axe`).toEqual([]);
    const width = page.viewportSize()?.width ?? 0;
    if (width <= 390) {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${screen.name} sideways scroll`).toBeLessThanOrEqual(1);
    }
    await matchBaseline(page, testInfo, screen.name);
    expect(problems, `${screen.name} console`).toEqual([]);
  });
}
