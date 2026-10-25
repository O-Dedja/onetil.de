/**
 * Browser regression checks against a running Next or Workers build.
 * Install Playwright in your tooling environment, then run:
 * TEST_BASE_URL=http://localhost:3000 node tests/browser-smoke.mjs
 * PLAYWRIGHT_MODULE can point to a tool-provided Playwright module;
 * CHROMIUM_PATH can select a system Chromium. No browser is downloaded here.
 * Set BROWSER_ARTIFACT_DIR to retain desktop/mobile screenshots.
 */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const base = process.env.TEST_BASE_URL ?? "http://localhost:3000";
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
const errors = [];
const watchErrors = (page) => {
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
};
const visit = async (page, route) => {
  const response = await page.goto(new URL(route, base).href, { waitUntil: "networkidle" });
  assert.equal(response.status(), 200, route);
  await page.getByRole("heading", { level: 1 }).waitFor();
};
const checkWidth = async (page) => {
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Page must fit its viewport");
};
const screenshot = async (page, name) => {
  if (!process.env.BROWSER_ARTIFACT_DIR) return;
  await mkdir(process.env.BROWSER_ARTIFACT_DIR, { recursive: true });
  await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, name), fullPage: true });
};

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await desktop.newPage();
  watchErrors(page);
  await visit(page, "/");
  await checkWidth(page);
  const total = await page.locator("main article").count();
  assert.ok(total > 0, "Published series must render");
  await page.getByRole("button", { name: /^Atmosphere/ }).click();
  assert.equal(await page.locator("main article").count(), 1);
  await page.getByRole("button", { name: /^All / }).click();
  await page.getByRole("searchbox").fill("Mauna Loa");
  assert.equal(await page.locator("main article").count(), 1);
  await page.getByRole("searchbox").fill("unmatchable-phenomenon");
  await page.getByText(/No phenomena matched/).waitFor();
  await page.getByRole("button", { name: "Reset Filters" }).click();
  assert.equal(await page.locator("main article").count(), total);
  await screenshot(page, "home-desktop.png");

  for (const id of ["sunspots", "co2-mauna-loa", "nile-water-level", "germany-electricity-demand", "earthquakes-m2-5", "geomagnetic-kp-index"]) {
    await visit(page, `/data/${id}`);
    await checkWidth(page);
    const paths = await page.locator("main svg path[d]").evaluateAll((nodes) => nodes.map((node) => node.getAttribute("d")));
    assert.ok(paths.length > 0, `${id} needs a chart`);
    assert.ok(paths.every((value) => !/NaN|Infinity/.test(value)), `${id} chart coordinates must be finite`);
  }

  await visit(page, "/data/sunspots");
  const chart = page.locator('svg[tabindex="0"]');
  await chart.focus();
  await chart.press("End");
  await page.getByRole("status").filter({ hasText: "Forecast" }).waitFor();
  await chart.press("Home");
  await page.getByRole("status").filter({ hasText: "Observed" }).waitFor();
  const bounds = await chart.boundingBox();
  await page.mouse.move(bounds.x + bounds.width * 0.3, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width * 0.7, bounds.y + bounds.height / 2, { steps: 6 });
  await page.mouse.up();
  await page.getByRole("button", { name: "Reset zoom", exact: true }).click();
  const interval = page.getByRole("button", { name: "80% interval", exact: true });
  await interval.click();
  assert.equal(await interval.getAttribute("aria-pressed"), "false");
  await interval.click();
  await page.getByRole("button", { name: "All", exact: true }).click();
  assert.match(await chart.locator("desc").textContent(), /1818/);
  await page.getByText("Read the data as a table", { exact: true }).click();
  assert.ok(await page.locator("table tbody tr").count() > 10, "Table must include observations and forecasts");

  const csvDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download Daily sunspot number as CSV", exact: true }).click();
  const csv = await csvDownload;
  assert.match(await readFile(await csv.path(), "utf8"), /Observed.*[\r\n][\s\S]*Forecast/);
  const pngDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export Daily sunspot number chart as PNG", exact: true }).click();
  const png = await pngDownload;
  assert.equal((await readFile(await png.path())).subarray(1, 4).toString(), "PNG");
  await page.getByRole("button", { name: /Current theme/ }).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await screenshot(page, "chart-desktop-dark.png");
  await visit(page, "/notes/recession-rate-distortion");
  assert.ok(await page.locator(".katex").count() > 0, "The essay's equations must render");
  await desktop.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mobilePage = await mobile.newPage();
  watchErrors(mobilePage);
  await visit(mobilePage, "/");
  await checkWidth(mobilePage);
  await screenshot(mobilePage, "home-mobile.png");
  await visit(mobilePage, "/data/sunspots");
  await checkWidth(mobilePage);
  await mobilePage.locator('svg[tabindex="0"]').tap();
  await mobilePage.getByRole("status").filter({ hasText: /Observed|Forecast/ }).waitFor();
  await screenshot(mobilePage, "chart-mobile.png");
  await mobilePage.setViewportSize({ width: 320, height: 720 });
  await checkWidth(mobilePage);
  await mobile.close();
  assert.deepEqual(errors, [], "No browser or hydration errors should occur");
  console.log("Browser smoke passed: charts, search, keyboard/touch, table, exports, themes, responsive layout, and rendered math.");
} finally {
  await browser.close();
}
