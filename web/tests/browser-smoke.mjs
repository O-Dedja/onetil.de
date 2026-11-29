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
let expectedForecastFailure = false;
const watchErrors = (page) => {
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (message) => { if (message.type() === "error" && !expectedForecastFailure) errors.push(message.text()); });
};
const visit = async (page, route) => {
  const response = await page.goto(new URL(route, base).href, { waitUntil: "networkidle" });
  assert.equal(response.status(), 200, route);
  await page.getByRole("heading", { level: 1 }).waitFor();
};
const checkWidth = async (page) => {
  const width = page.viewportSize().width;
  assert.ok(await page.evaluate(expectedWidth => document.documentElement.scrollWidth <= expectedWidth + 1, width), "Page must fit its configured viewport");
};
const screenshot = async (page, name) => {
  if (!process.env.BROWSER_ARTIFACT_DIR) return;
  await mkdir(process.env.BROWSER_ARTIFACT_DIR, { recursive: true });
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: path.join(process.env.BROWSER_ARTIFACT_DIR, name), fullPage: true, animations: "disabled" });
};

try {
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 1000 }, acceptDownloads: true });
  const page = await desktop.newPage();
  watchErrors(page);
  await visit(page, "/");
  await checkWidth(page);
  assert.equal(await page.locator('main article[data-series-id]').count(),6,'The home page should preview six diverse records');
  await screenshot(page, "home-desktop.png");
  await page.getByRole('link',{name:'Explore the data',exact:false}).click();
  await page.getByRole('heading',{name:'Observation register'}).waitFor();
  const total=await page.locator('main [data-series-id]').count();
  assert.equal(total,14,'All registry and comparison series must be discoverable together');
  assert.equal(await page.getByRole('navigation',{name:'Primary',exact:true}).getByRole('link',{name:'Data',exact:true}).getAttribute('aria-current'),'page');
  await page.getByRole('button',{name:/^Hourly /}).click();
  assert.equal(await page.locator('main [data-series-id]').count(),2);
  await page.getByRole('button',{name:/^Daily /}).click();
  assert.equal(await page.locator('main [data-series-id]').count(),9);
  const collectingButton=page.getByRole('button',{name:/^Collecting /});
  if(await collectingButton.count()) {
    const collectingCount=Number(await collectingButton.locator('span').innerText());
    await collectingButton.click();
    assert.equal(await page.locator('main [data-series-id]').count(),collectingCount);
    assert.equal(await page.locator('main [data-series-id] svg').count(),0,'Pending feeds must not draw fabricated histories');
  }
  await page.getByRole('button',{name:/^All series /}).click();
  await page.getByLabel('Filter by theme',{exact:true}).selectOption('Atmosphere');
  assert.equal(await page.locator('main [data-series-id]').count(),1);
  await page.getByLabel('Filter by theme',{exact:true}).selectOption('all');
  await page.getByRole("searchbox").fill("Mauna Loa");
  assert.equal(await page.locator('main [data-series-id]').count(), 1);
  await page.getByRole('button',{name:'Cards',exact:true}).click();
  assert.equal(await page.locator('main article[data-series-id]').count(),1);
  await page.reload({waitUntil:'networkidle'});
  assert.equal(await page.getByRole('searchbox').inputValue(),'Mauna Loa','Search should survive a reload');
  assert.equal(await page.getByRole('button',{name:'Cards',exact:true}).getAttribute('aria-pressed'),'true');
  await page.getByRole('button',{name:'List',exact:true}).click();
  await page.getByRole("searchbox").fill("unmatchable-phenomenon");
  await page.getByRole('heading',{name:'No observations match this search.'}).waitFor();
  await page.getByRole("button", { name: "Clear filters",exact:true }).first().click();
  assert.equal(await page.locator('main [data-series-id]').count(), total);
  await page.getByRole('searchbox').fill('Arctic');
  await page.locator('[data-series-id=lab-arctic-ice] a').click();
  await page.getByRole('heading',{name:'The edge of the ice.'}).waitFor();
  assert.equal(await page.getByRole('navigation',{name:'Primary',exact:true}).getByRole('link',{name:'Forecast lab',exact:true}).getAttribute('aria-current'),'page');
  await page.goBack({waitUntil:'networkidle'});
  assert.equal(await page.getByRole('searchbox').inputValue(),'Arctic');
  await page.getByRole('button',{name:'Clear filters',exact:true}).click();
  await screenshot(page, "data-desktop.png");
  for (const removed of ["earthquakes-m2-5", "geomagnetic-kp-index"]) {
    assert.equal((await page.request.get(new URL(`/data/${removed}`, base).href)).status(), 404);
    assert.equal((await page.request.get(new URL(`/api/forecast?id=${removed}`, base).href)).status(), 404);
  }

  for (const id of ["sunspots", "co2-mauna-loa", "nile-water-level", "germany-electricity-demand", "rhine-kaub-water-level"]) {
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
  // Origin movement changes the training cutoff while retaining later actuals.
  await visit(page, "/data/co2-mauna-loa");
  await page.getByRole("button", { name: "5Y", exact: true }).click();
  const experimentChart = page.locator('svg[tabindex="0"]');
  const oldOrigin = await page.getByLabel("Forecast origin date", { exact: true }).inputValue();
  const oldWindow = (await experimentChart.locator("desc").textContent()).split("Displayed from ")[1];
  const originLine = await page.locator('[data-forecast-origin="true"] line').boundingBox();
  const experimentBounds = await experimentChart.boundingBox();
  await page.mouse.move(originLine.x, originLine.y + 10);
  await page.mouse.down();
  await page.mouse.move(experimentBounds.x + experimentBounds.width * 0.55, originLine.y + 10, { steps: 10 });
  await page.mouse.up();
  const movedOrigin = await page.getByLabel("Forecast origin date", { exact: true }).inputValue();
  assert.ok(movedOrigin < oldOrigin, "The forecast origin must move back into history");
  assert.equal((await experimentChart.locator("desc").textContent()).split("Displayed from ")[1], oldWindow, "Dragging the origin must preserve the selected viewport");
  await page.getByLabel("Forecast model", { exact: true }).selectOption("naive-drift");
  const experimentResponse = page.waitForResponse(response => response.url().includes("/api/forecast") && response.request().method() === "POST");
  await page.getByRole("button", { name: "Run forecast", exact: true }).click();
  const response = await experimentResponse;
  assert.equal(response.status(), 200);
  const experiment = await response.json();
  assert.equal(experiment.model, "naive-drift");
  assert.equal(experiment.origin, movedOrigin);
  assert.equal(experiment.training.end, movedOrigin);
  assert.ok(experiment.comparison.count > 0, "Forecasts from history need comparison with later observations");
  await page.getByLabel("Selected-origin forecast evaluation", { exact: true }).waitFor();
  assert.equal(await page.getByLabel("Selected-origin forecast evaluation", { exact: true }).locator("time").getAttribute("datetime"), movedOrigin);
  await experimentChart.focus();
  await experimentChart.press("Home");
  // Traverse all displayed dates, including overlapping actual/forecast dates.
  const visitedReadouts = new Set();
  for (let index = 0; index < 100; index++) {
    await experimentChart.press("ArrowRight");
    visitedReadouts.add(await page.getByRole("status").filter({ hasText: /Observed|Forecast/ }).last().textContent());
  }
  assert.ok([...visitedReadouts].some(value => /Observed.*Forecast/.test(value)), "An overlapping date must show both actual and predicted values");
  assert.ok(visitedReadouts.size > 40, "Keyboard inspection must not get stuck on overlapping dates");
  await screenshot(page, "forecast-history-desktop.png");

  // A delayed response for an old selection must not overwrite a newer run.
  await page.route("**/api/forecast", async route => {
    const payload = route.request().postDataJSON();
    const result = await route.fetch();
    if (payload.origin === "2024-09-01") await new Promise(resolve => setTimeout(resolve, 350));
    await route.fulfill({ response: result }).catch(() => {});
  });
  await page.getByLabel("Forecast origin date", { exact: true }).fill("2024-09-01");
  await page.getByRole("button", { name: "Run forecast", exact: true }).click();
  await page.getByLabel("Forecast origin date", { exact: true }).fill("2025-09-01");
  await page.getByRole("button", { name: "Run forecast", exact: true }).click();
  await page.getByLabel("Selected-origin forecast evaluation", { exact: true }).locator('time[datetime="2025-09-01"]').waitFor();
  await new Promise(resolve => setTimeout(resolve, 450));
  assert.equal(await page.getByLabel("Selected-origin forecast evaluation", { exact: true }).locator("time").getAttribute("datetime"), "2025-09-01");
  await page.unroute("**/api/forecast");

  if (process.env.TEST_MODEL_SERVICE === "1") {
    for (const model of ["autoets", "autoarima"]) {
      await page.getByLabel("Forecast model", { exact: true }).selectOption(model);
      const modelResponse = page.waitForResponse(response => response.url().includes("/api/forecast") && response.request().method() === "POST");
      await page.getByRole("button", { name: "Run forecast", exact: true }).click();
      const serviceResponse = await modelResponse;
      assert.equal(serviceResponse.status(), 200, `${model}: ${await serviceResponse.text()}`);
      await page.getByLabel("Selected-origin forecast evaluation", { exact: true }).waitFor();
      assert.match(await page.getByLabel("Selected-origin forecast evaluation", { exact: true }).textContent(), new RegExp(model));
    }
  }

  // Errors are explicit; choosing Chronos must never display a baseline result.
  expectedForecastFailure = true;
  await page.route("**/api/forecast", route => route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "Chronos-2 test service unavailable" }) }));
  await page.getByLabel("Forecast model", { exact: true }).selectOption("chronos-2");
  await page.getByRole("button", { name: "Run forecast", exact: true }).click();
  await page.getByRole("alert").filter({ hasText: "Chronos-2 test service unavailable" }).waitFor();
  assert.equal(await page.getByLabel("Selected-origin forecast evaluation", { exact: true }).count(), 0);
  await page.unroute("**/api/forecast");
  expectedForecastFailure = false;
  await page.getByRole("button", { name: "Reset to published view", exact: true }).click();
  assert.equal(await page.getByLabel("Forecast origin date", { exact: true }).inputValue(), oldOrigin);
  assert.equal(await page.getByLabel("Forecast model", { exact: true }).inputValue(), "seasonal-naive");
  assert.equal(await page.getByRole("alert").filter({ hasText: "Chronos-2 test service unavailable" }).count(), 0);

  await visit(page, "/notes/recession-rate-distortion");
  assert.ok(await page.locator(".katex").count() > 0, "The essay's equations must render");

  await visit(page, "/studies/little-prince");
  const walkMap = page.getByRole("img", { name: "Desert map of the Little Prince’s walk" });
  const step = page.getByRole("button", { name: "Step", exact: true });
  const walkStatus = page.getByRole("status");
  await walkStatus.filter({ hasText: "Step 0. 0 returns." }).waitFor();
  // Give the controls a predictable east–west excursion without changing the study's initial state.
  await page.evaluate(() => {
    const draws = [0.25, 0.75];
    Math.random = () => draws.shift() ?? 0;
  });
  await step.focus();
  await page.keyboard.press("Enter");
  await walkStatus.filter({ hasText: "Step 1. 0 returns. Position (1, 0)." }).waitFor();
  await page.keyboard.press("Enter");
  await walkStatus.filter({ hasText: "Step 2. 1 return" }).waitFor();
  await page.getByText("Return steps · 2", { exact: true }).waitFor();
  await page.getByText("At the well (0, 0)", { exact: true }).waitFor();
  assert.equal(await page.getByRole("region", { name: "Return timeline" }).locator("line").count(), 1);
  assert.match(await walkMap.getAttribute("aria-labelledby"), /description/);
  await page.getByText("Why does the limit equal one?", { exact: true }).click();
  assert.equal(await page.locator("main details").getAttribute("open"), "");
  await page.getByRole("button", { name: "Reset", exact: true }).click();
  await walkStatus.filter({ hasText: "Step 0. 0 returns." }).waitFor();
  assert.equal(await page.getByRole("region", { name: "Return timeline" }).locator("line").count(), 0);
  await screenshot(page, "little-prince-desktop.png");
  const macroCsv = "**/studies/macro-monitor/*.csv";
  let releaseHistory;
  const waitForHistory = new Promise(resolve => { releaseHistory = resolve; });
  await page.route(macroCsv, async route => {
    await waitForHistory;
    await route.continue();
  });
  const historyRequested = page.waitForRequest(macroCsv);
  await page.goto(new URL("/studies/macro-monitor", base).href, { waitUntil: "domcontentloaded" });
  await historyRequested;
  const macroChart = page.getByRole("img", { name: /history,.*Use arrow keys/ });
  const fullHistory = page.getByRole("button", { name: "All", exact: true });
  await fullHistory.click();
  const previewLabel = await macroChart.getAttribute("aria-label");
  const historyReceived = page.waitForResponse(macroCsv);
  releaseHistory();
  assert.equal((await historyReceived).status(), 200);
  await page.waitForFunction(label => {
    const chart = document.querySelector("main svg[role=img]");
    return chart && chart.getAttribute("aria-label") !== label;
  }, previewLabel);
  assert.equal(await fullHistory.getAttribute("aria-pressed"), "true", "Loading history must preserve the selected range");
  await page.unroute(macroCsv);

  await desktop.close();

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  const mobilePage = await mobile.newPage();
  watchErrors(mobilePage);
  await visit(mobilePage, "/");
  await checkWidth(mobilePage);
  await screenshot(mobilePage, "home-mobile.png");
  await visit(mobilePage,'/data');
  await checkWidth(mobilePage);
  await mobilePage.getByRole('button',{name:/^Monthly /}).click();
  assert.equal(await mobilePage.locator('main [data-series-id]').count(),2);
  await mobilePage.getByRole('button',{name:'Clear filters',exact:true}).click();
  await screenshot(mobilePage,'data-mobile.png');
  await mobilePage.setViewportSize({width:320,height:720});
  await checkWidth(mobilePage);
  await mobilePage.getByRole('button',{name:'Cards',exact:true}).click();
  await checkWidth(mobilePage);
  await mobilePage.setViewportSize({width:390,height:844});
  await visit(mobilePage, "/data/sunspots");
  await checkWidth(mobilePage);
  await mobilePage.locator('svg[tabindex="0"]').tap();
  await mobilePage.getByRole("status").filter({ hasText: /Observed|Forecast/ }).waitFor();
  await screenshot(mobilePage, "chart-mobile.png");
  await visit(mobilePage, "/data/co2-mauna-loa");
  await mobilePage.getByRole("button", { name: "5Y", exact: true }).click();
  await mobilePage.locator('svg[tabindex="0"]').scrollIntoViewIfNeeded();
  const touchOrigin = await mobilePage.getByLabel("Forecast origin date", { exact: true }).inputValue();
  const touchLine = await mobilePage.locator('[data-forecast-origin="true"] line').boundingBox();
  const touchChart = await mobilePage.locator('svg[tabindex="0"]').boundingBox();
  const touchSession = await mobile.newCDPSession(mobilePage);
  await touchSession.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: touchLine.x, y: touchLine.y + 10 }] });
  for (let step = 1; step <= 8; step++) await touchSession.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: touchLine.x - (touchLine.x - touchChart.x) * 0.4 * step / 8, y: touchLine.y + 10 }] });
  await touchSession.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  assert.ok(await mobilePage.getByLabel("Forecast origin date", { exact: true }).inputValue() < touchOrigin, "Touch dragging must change the forecast origin");
  await screenshot(mobilePage, "forecast-history-mobile.png");

  await mobilePage.setViewportSize({ width: 320, height: 720 });
  await checkWidth(mobilePage);
  await visit(mobilePage, "/studies/little-prince");
  await checkWidth(mobilePage);
  await mobilePage.getByLabel("Speed", { exact: true }).selectOption("30");
  await mobilePage.getByRole("button", { name: "Play", exact: true }).tap();
  await mobilePage.waitForFunction(() => {
    const steps = document.querySelector("main dl dd");
    return Number(steps?.textContent) >= 5;
  });
  await mobilePage.getByRole("button", { name: "Pause", exact: true }).tap();
  const pausedSteps = await mobilePage.locator("main dl dd").first().textContent();
  await mobilePage.getByRole("button", { name: "Step", exact: true }).tap();
  assert.equal(Number(await mobilePage.locator("main dl dd").first().textContent()), Number(pausedSteps) + 1);
  await mobilePage.getByText("Why does the limit equal one?", { exact: true }).tap();
  await checkWidth(mobilePage);
  await screenshot(mobilePage, "little-prince-mobile.png");
  await mobile.close();
  assert.deepEqual(errors, [], "No browser or hydration errors should occur");
  console.log("Browser smoke passed: 14-series catalogue, search/filter restoration, navigation, five dataset explorers, historical origin mouse/touch drag, comparisons, request cancellation, errors, exports, themes, mobile layouts, Little Prince returns, and math.");
} finally {
  await browser.close();
}
