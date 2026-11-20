/** Browser checks against the built Cloudflare Worker; no model/API needed. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:8787";
const artifactDir = process.env.BROWSER_ARTIFACT_DIR;
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {}),
});
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await context.newPage();
  page.on("pageerror", error => errors.push(String(error)));
  page.on("console", message => { if (message.type() === "error") errors.push(message.text()); });
  const visit = async route => {
    const response = await page.goto(new URL(route, base).href, { waitUntil: "networkidle" });
    assert.equal(response.status(), 200);
  };
  const checkWidth = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "Page fits viewport");
  const checkPaths = async () => {
    const paths = await page.locator("main svg path[d]").evaluateAll(nodes => nodes.map(node => node.getAttribute("d")));
    assert.ok(paths.length >= 5);
    assert.ok(paths.every(d => !/NaN|Infinity/.test(d)));
  };
  const screenshot = async name => {
    if (!artifactDir) return;
    await mkdir(artifactDir, { recursive: true });
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({ path: path.join(artifactDir, name), fullPage: true, animations: "disabled" });
  };
  await visit("/");
  assert.equal(await page.locator('main article[data-series-id]').count(), 6);
  await page.locator('main a[href="/studies/eclipse"]').click();
  await page.getByRole("heading", { level: 1, name: "A shadow in daylight." }).waitFor();
  assert.equal(await page.evaluate(() => scrollY), 0, "Entering from the homepage opens the study at its beginning");
  assert.equal(await page.getByTestId("energy").textContent(), "581");
  assert.equal(await page.getByTestId("percent").textContent(), "34.1");
  assert.equal(await page.locator('main svg[role="img"]:visible').count(),1,'Only one plot should be visible at a time');
  assert.ok((await page.getByTestId('energy').boundingBox()).y<650,'The result should precede the chart and be visible near the top');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<2200),'The default study should stay concise');
  await page.getByRole('button',{name:'Difference',exact:true}).click();
  assert.equal(await page.locator('main svg[role="img"]:visible').count(),1);
  await page.getByRole('img',{name:/Signed difference/}).waitFor();
  await page.getByRole('button',{name:'Sunlight',exact:true}).click();
  await checkWidth();
  await checkPaths();
  await screenshot("eclipse-desktop.png");

  await page.getByLabel("Reference day", { exact: true }).selectOption("2015-03-18");
  assert.equal(await page.getByTestId("energy").textContent(), "559");
  await page.getByText('More comparison options',{exact:true}).click();
  await page.getByLabel("Adjustment", { exact: true }).selectOption("raw");
  assert.equal(await page.getByTestId("energy").textContent(), "485");
  await page.getByLabel("Reference day", { exact: true }).selectOption("mean");
  assert.equal(await page.getByTestId("energy").textContent(), "444");
  const slider = page.getByRole("slider", { name: "Inspect the record" });
  await slider.focus();
  await slider.press("ArrowRight");
  assert.equal(await slider.inputValue(), "660");
  assert.match(await slider.getAttribute("aria-valuetext"), /11:00.*Measured/);
  await page.getByRole("button", { name: "Zoom to 09:00–12:00" }).click();
  assert.equal(await slider.getAttribute("min"), "540");
  await slider.press("Home");
  assert.equal(await slider.inputValue(), "540");
  await checkPaths();
  await page.getByRole("button", { name: "Show surrounding hours" }).click();
  await page.getByLabel("Adjustment", { exact: true }).selectOption("fitted");
  await page.getByLabel("Day to examine", { exact: true }).selectOption("placebo");
  assert.equal(await page.getByLabel("Reference day", { exact: true }).isDisabled(), true);
  assert.equal(await page.getByTestId("energy").textContent(), "-45");
  assert.equal(await page.getByTestId("percent").textContent(), "-3.1");
  await page.getByText("Inspect the calculation", { exact: true }).click();
  await page.getByText("Read the analysis window as a table", { exact: true }).click();
  assert.equal(await page.locator("table tbody tr").count(), 19);
  const downloading = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download this comparison" }).click();
  const download = await downloading;
  const csv = await readFile(await download.path(), "utf8");
  assert.match(csv, /source_sha256,time_basis/);
  assert.match(csv, /2015-03-19,10:50/);
  assert.equal(csv.trim().split("\r\n").length, 145);
  await page.getByLabel("Day to examine", { exact: true }).selectOption("eclipse");
  assert.equal(await page.getByLabel("Reference day", { exact: true }).inputValue(), "mean");
  assert.equal(await page.getByTestId("energy").textContent(), "581");

  await visit("/studies/eclipse");
  await page.getByRole("button", { name: /Current theme/ }).click();
  assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
  await checkPaths();
  await screenshot("eclipse-dark.png");
  await page.getByRole("button", { name: /Current theme/ }).click();

  for (const width of [768, 414, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await checkWidth();
    await checkPaths();
    if (width === 390) await screenshot("eclipse-mobile.png");
  }
  await page.getByText("Read the analysis window as a table", { exact: true }).click();
  await checkWidth();
  await visit("/");
  await checkWidth();
  await screenshot("home-study-mobile.png");
  await page.getByRole("link", { name: "Studies", exact: true }).click();
  await page.getByRole("link", { name: "A shadow in daylight." }).click();
  await page.getByRole("heading", { level: 1, name: "A shadow in daylight." }).waitFor();
  assert.deepEqual(errors, [], "No hydration or browser errors");
  console.log("Eclipse browser checks passed: calculations, references, fitting, placebo, keyboard inspection, zoom, CSV, table, themes, mobile widths, and navigation.");
} finally {
  await browser.close();
}
