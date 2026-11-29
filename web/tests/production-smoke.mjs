import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { readFile } from "node:fs/promises";

// Exercise the actual built deployment, including bundled data and the API.
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

for (const route of ["/", "/data", "/data/sunspots", "/notes", "/notes/recession-rate-distortion", "/colophon", "/studies", "/studies/macro-monitor", "/studies/little-prince", "/studies/eclipse", "/studies/forecast-comparison", "/studies/forecast-comparison/wind", "/studies/forecast-comparison/bitcoin"]) {
  test(`production content: ${route}`, async () => {
    const response = await fetch(new URL(route, base));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /onetil/i);
    assert.doesNotMatch(html, /The registry is empty|Internal Server Error|Application error/);
  });
}

test('home and data expose the world catalogue without embedding full forecast histories',async()=>{
  const catalog=JSON.parse(await readFile(new URL('../.generated/observations.json',import.meta.url),'utf8'));
  const home=await (await fetch(new URL('/',base))).text();
  const data=await (await fetch(new URL('/data',base))).text();
  assert.equal([...home.matchAll(/data-series-id="([^"]+)"/g)].length,6);
  assert.deepEqual([...data.matchAll(/data-series-id="([^"]+)"/g)].map(m=>m[1]).sort(),catalog.map(s=>s.id).sort());
  for(const s of catalog) assert.ok(data.includes(s.href),`${s.title} must lead to its own series`);
  for(const html of [home,data]) {
    assert.ok(Buffer.byteLength(html)<150000,'Browse pages must remain lightweight');
    assert.doesNotMatch(html, /inputHash|contextCount|model tensors/);
  }
  assert.equal(catalog.length,14);
  assert.doesNotMatch(data,/lab-fraser|A river in motion/);
  assert.match(data,/Historical archive/);
});

test("The Little Prince starts at the well and the study explains the exact return odds", async () => {
  const response = await fetch(new URL("/studies/little-prince", base));
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /The Little Prince is at \(0, 0\) after 0 steps/);
  assert.match(html, /<dt>Steps taken<\/dt><dd>0<\/dd>/);
  assert.match(html, /<dt>Returns<\/dt><dd[^>]*>0<\/dd>/);
  assert.match(html, /Why does the limit equal one/);
  assert.match(html, /katex-mathml/);

  assert.match(html, /Back by step 2<\/dt><dd>25%<\/dd>/);
  assert.match(html, /Back by step 4<\/dt><dd>32\.8125%<\/dd>/);
  for (const legacy of ["/studies/paper-city", "/studies/stained-glass"]) {
    const old = await fetch(new URL(legacy, base), { redirect: "manual" });
    assert.equal(old.status, 308);
    assert.equal(new URL(old.headers.get("location"), base).pathname, "/studies/little-prince");
  }
});

test("macro monitor publishes dated and downloadable source observations", async () => {
  const route = "/studies/macro-monitor";
  const [page, snapshot] = await Promise.all([
    fetch(new URL(route, base)),
    fetch(new URL(`${route}/snapshot.json`, base)),
  ]);
  assert.equal(page.status, 200);
  assert.equal(snapshot.status, 200);
  const html = await page.text();
  const archive = await snapshot.json();
  assert.match(html, /Most unusual moves/);
  assert.match(html, /Economic releases/);
  assert.match(html, /Last successful check/);
  assert.equal(archive.series.length, 15);
  assert.ok(Buffer.byteLength(html) < 140000, "The page should include recent previews only");
  assert.deepEqual([...new Set(archive.series.map(series => series.frequency))].sort(), ["daily", "monthly", "quarterly"]);
  for (const list of ["/studies", "/sitemap.xml"]) {
    assert.ok((await (await fetch(new URL(list, base))).text()).includes(route));
  }
  await Promise.all(archive.series.map(async series => {
    assert.ok(series.date <= series.inputDate && series.inputDate <= archive.checkedOn, series.id);
    assert.ok(series.sourceUrl.startsWith("https://"), series.id);
    const download = await fetch(new URL(`${route}/${series.id}.csv`, base));
    assert.equal(download.status, 200, series.id);
    const body = await download.text();
    assert.equal(createHash("sha256").update(body).digest("hex"), series.digest, series.id);
    const rows = body.trim().split("\n").slice(1).map(line => line.split(","));
    assert.ok(rows.length >= 35, series.id);
    for (let i = 1; i < rows.length; i++) assert.ok(rows[i][0] > rows[i - 1][0], series.id);
    assert.equal(rows.at(-1)[0], series.date, series.id);
    assert.equal(Number(rows.at(-1)[1]), series.value, series.id);
    if (series.percentile !== null) {
      assert.equal(series.frequency, "daily", series.id);
      assert.ok(series.percentile >= 0 && series.percentile <= 100, series.id);
      assert.equal(rows.at(-6)[0], series.earlier, series.id);
    }
  }));
});

test("eclipse study serves actual observations, initial calculations and source limitations", async () => {
  const response = await fetch(new URL("/studies/eclipse", base));
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /A shadow in daylight/);
  assert.match(html, /581/);
  assert.match(html, /34\.1/);
  assert.match(html, /not a confidence interval/);
  assert.match(html, /time zone and averaging convention/);
  assert.match(html, /crlsierra\/Eclipse2015/);
  assert.equal([...html.matchAll(/<figure(?![^>]*hidden)/g)].length,1);
  assert.match(html,/More comparison options/);
  assert.match(html,/Source, method/);
});

test("eclipse observations and settings are downloadable without repository access", async () => {
  const response = await fetch(new URL("/studies/eclipse.json", base));
  assert.equal(response.status, 200);
  const saved = await response.json();
  assert.equal(saved.sourceSha256, "03cc10f00e25675370148b450f9bcc45e80f94f50924026b42c2515699889637");
  assert.equal(Object.values(saved.days).flat().length, 432);
  assert.deepEqual(saved.analysisWindow, [540, 720]);
});

test("forecast endpoint serves published values, model and evaluation together", async () => {
  const response = await fetch(new URL("/api/forecast?id=sunspots", base));
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.id, "sunspots");
  assert.ok(result.provenance.source);
  assert.ok(result.forecastMeta.model);
  assert.ok(result.forecast.length > 0);
  assert.ok(result.evaluation.length > 0);
  const published = JSON.parse(await readFile(new URL("../../data/registry/sunspots.json", import.meta.url), "utf8"));
  assert.deepEqual(result.forecast, published.forecast);
  assert.deepEqual(result.forecastMeta, published.forecastMeta);
  assert.deepEqual(result.evaluation, published.evaluation);
  for (const point of result.forecast) {
    assert.ok(Number.isFinite(point.lower) && Number.isFinite(point.median) && Number.isFinite(point.upper));
    assert.ok(point.lower <= point.median && point.median <= point.upper);
  }
});

test("forecast endpoint rejects missing, unsafe and unknown dataset ids", async () => {
  for (const query of ["", "?id=../engine", "?id=%2Fetc%2Fpasswd"]) {
    assert.equal((await fetch(new URL(`/api/forecast${query}`, base))).status, 400);
  }
  assert.equal((await fetch(new URL("/api/forecast?id=does-not-exist", base))).status, 404);
});

test("interactive forecasts use a selected historical origin and compare later actuals", async () => {
  const published = JSON.parse(await readFile(new URL("../../data/registry/co2-mauna-loa.json", import.meta.url), "utf8"));
  const origin = published.observations[100].date;
  const response = await fetch(new URL("/api/forecast", base), {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id: published.id, model: "naive-drift", origin, horizon: 6 }),
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.model, "naive-drift");
  assert.equal(result.origin, origin);
  assert.equal(result.training.end, origin);
  assert.equal(result.training.count, 101);
  assert.equal(result.forecast.length, 6);
  assert.ok(result.forecast.every(point => point.date > origin));
  assert.equal(result.comparison.count, 6);
  assert.ok(result.evaluation.some(metric => metric.metric === "coverage"));
});

test("interactive endpoint rejects data injection, invalid models, origins and cross-site requests", async () => {
  const valid = { id: "co2-mauna-loa", model: "naive-drift", origin: "2000-01-01", horizon: 6 };
  const send = (body, headers = {}) => fetch(new URL("/api/forecast", base), {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
  });
  assert.equal((await send({ ...valid, observations: [] })).status, 400);
  assert.equal((await send({ ...valid, model: "invented" })).status, 400);
  assert.equal((await send({ ...valid, horizon: 121 })).status, 400);
  assert.equal((await send({ ...valid, origin: "2000-01-15" })).status, 422);
  assert.equal((await send({ ...valid, id: "does-not-exist" })).status, 404);
  assert.equal((await send(valid, { Origin: "https://other.example" })).status, 403);
});

test("unknown pages return a real 404", async () => {
  for (const route of ["/data/does-not-exist", "/notes/does-not-exist"]) {
    assert.equal((await fetch(new URL(route, base))).status, 404);
  }
});


test("forecast comparison publishes honest state and downloadable model provenance", async () => {
  const html = await (await fetch(new URL("/studies/forecast-comparison", base))).text();
  assert.match(html, /An economy in the meter/);
  for (const model of ["Chronos-2", "TimesFM 2.5", "Timestral 209M", "AutoARIMA"]) assert.ok(html.includes(model));
  const response = await fetch(new URL("/studies/forecast-comparison.json", base));
  assert.equal(response.status, 200);
  const artifact = await response.json();
  assert.ok([12,28].includes(artifact.horizon));
  if (artifact.status === "ready") {
    assert.equal(artifact.models.length, 4);
    assert.deepEqual(artifact.models.map(m=>m.id).sort(),["autoarima","chronos-2","timesfm-2.5","timestral"]);
    const reference=artifact.models.find(m=>m.id === "autoarima");
    assert.equal(reference.kind,"fitted");
    assert.equal(reference.settings.approximation,false);
    assert.equal(reference.settings.season_length,artifact.seasonLength);
    for (const model of artifact.models) {
      assert.match(model.revision, model.id === "autoarima" ? /^[a-f0-9]{64}$/ : /^[a-f0-9]{40}$/);
      assert.equal(model.entries.length, artifact.checkpoints.length);
      for (const entry of model.entries) {
        assert.equal(entry.inputHash, artifact.checkpoints.find(c => c.origin === entry.origin).inputHash);
        if (model.id === "autoarima") { assert.equal(entry.fit.order.length,3); assert.equal(entry.fit.seasonalOrder.length,4); }
        assert.equal(entry.quantiles.length, artifact.horizon);
        assert.ok(entry.quantiles.every(r => r.length === 3 && r.every(Number.isFinite) && r[0] <= r[1] && r[1] <= r[2]));
      }
    }
  } else {
    assert.equal(artifact.status, "pending");
    assert.equal(artifact.models.length, 0);
    assert.match(html, /No complete four-model comparison/);
  }
});


for (const [series, file, units, lag] of [["wind","forecast-wind","GWh",7],["bitcoin","forecast-bitcoin","USD",1]]) {
  test(`new forecast lab: ${series} source, units and complete model outputs`, async () => {
    const response = await fetch(new URL(`/studies/${file}.json`, base));
    assert.equal(response.status,200);
    const artifact = await response.json();
    assert.equal(artifact.seriesId,series);
    assert.equal(artifact.source.units,units);
    assert.equal(artifact.seasonLength,lag);
    assert.equal(artifact.horizon,28);
    const html = await (await fetch(new URL(`/studies/forecast-comparison/${series}`,base))).text();
    if (artifact.status === "pending") {
      assert.equal(artifact.models.length,0);
      assert.match(html,/No simulated observations or forecasts/);
      return;
    }
    assert.equal(artifact.status,"ready");
    assert.equal(artifact.models.length,4);
    assert.equal(artifact.checkpoints.length,7);
    assert.deepEqual(artifact.models.map(m=>m.id).sort(),["autoarima","chronos-2","timesfm-2.5","timestral"]);
    const reference=artifact.models.find(m=>m.id === "autoarima");
    assert.equal(reference.kind,"fitted");
    assert.equal(reference.settings.approximation,false);
    assert.equal(reference.settings.season_length,artifact.seasonLength);
    for (const model of artifact.models) {
      assert.match(model.revision,model.id === "autoarima" ? /^[a-f0-9]{64}$/ : /^[a-f0-9]{40}$/);
      assert.equal(model.entries.length,7);
      for (const entry of model.entries) {
        const checkpoint = artifact.checkpoints.find(c=>c.origin===entry.origin);
        assert.equal(entry.inputHash,checkpoint.inputHash);
        if (model.id === "autoarima") { assert.equal(entry.fit.order.length,3); assert.ok([1,lag].includes(entry.fit.seasonalOrder[3])); }
        assert.equal(entry.quantiles.length,28);
        assert.ok(entry.quantiles.every(row=>row.length===3 && row.every(Number.isFinite) && row[0]<=row[1] && row[1]<=row[2]));
        assert.equal(entry.scores===null,checkpoint.actual.length!==28);
      }
    }
    assert.ok(new TextEncoder().encode(html).length < 120000, 'Lab HTML must stay lightweight; histories belong in static JSON');
    assert.ok(html.includes(units));
    assert.ok(html.includes(artifact.observations.at(-1).date));
    if (series === "bitcoin") assert.match(html,/completed UTC day/);
  });
}

const worldCatalog=JSON.parse(await readFile(new URL('../../data/forecast-labs.json',import.meta.url),'utf8'));
for (const id of ['stackoverflow','arctic-ice','hong-kong','nyc-noise','wikipedia','san-francisco']) {
  const profile=worldCatalog[id];
  test(`world lab ${id}: route, source status and honest forecast readiness`,async()=>{
    const response=await fetch(new URL(profile.href,base));
    assert.equal(response.status,200);
    const html=await response.text();
    assert.ok(html.includes(profile.pageTitle));
    assert.ok(html.includes(profile.units));
    assert.ok(new TextEncoder().encode(html).length<120000);
    const dataResponse=await fetch(new URL(`/studies/${profile.artifact}.json`,base));
    assert.equal(dataResponse.status,200);
    const artifact=await dataResponse.json();
    assert.equal(artifact.seriesId,id);
    assert.equal(artifact.source.units,profile.units);
    const statusResponse=await fetch(new URL(`/studies/${profile.artifact}-status.json`,base));
    assert.equal(statusResponse.status,200);
    const status=await statusResponse.json();
    assert.ok(typeof status.condition==='string');
    if (artifact.status!=='ready') {
      assert.equal(artifact.models.length,0);
      assert.equal(artifact.observations.length,0);
      assert.ok(status.message.length>0);
      return;
    }
    const hourly=profile.frequency==='hourly';
    assert.ok(artifact.observations.length>=(hourly?824:680));
    assert.equal(artifact.frequency,profile.frequency);
    assert.equal(artifact.horizon,profile.horizon);
    for (let i=1;i<artifact.observations.length;i++) assert.equal(Date.parse(artifact.observations[i].date)-Date.parse(artifact.observations[i-1].date),hourly?3600000:86400000);
    assert.equal(artifact.models.length,4);
    assert.equal(artifact.checkpoints.length,7);
    assert.equal(artifact.source.dayTimeZone,profile.timeZone);
    for (const model of artifact.models) {
      assert.equal(model.entries.length,7);
      for (const entry of model.entries) {
        assert.equal(entry.inputHash,artifact.checkpoints.find(c=>c.origin===entry.origin).inputHash);
        assert.equal(entry.quantiles.length,profile.horizon);
        assert.ok(entry.quantiles.every(row=>row.length===3 && row.every(Number.isFinite) && row[0]<=row[1] && row[1]<=row[2]));
      }
    }
  });
}


test('retired Fraser lab is removed from routes, assets and discovery',async()=>{
  for(const path of ['/studies/forecast-comparison/fraser','/studies/forecast-fraser.json','/studies/forecast-fraser-status.json']) assert.equal((await fetch(new URL(path,base))).status,404);
  for(const path of ['/sitemap.xml','/studies/forecast-comparison']) assert.doesNotMatch(await (await fetch(new URL(path,base))).text(),/forecast-comparison\/fraser/);
});

test("retired pages and downloads are gone from production and discovery", async () => {
  const removed = ["/studies/economic-atlas", "/studies/market-globe",
    "/studies/economic-indicators.json", "/studies/market-closes.json", "/events", "/events/record.json"];
  for (const path of removed) {
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 404, path);
  }
  for (const path of ["/", "/studies", "/sitemap.xml"]) {
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 200, path);
    const content = await response.text();
    for (const retired of removed) assert.ok(!content.includes(retired), `${path} links to ${retired}`);
    assert.ok(content.includes("/studies/eclipse"));
    assert.ok(content.includes("/studies/little-prince"));
    assert.ok(!content.includes("/studies/stained-glass"));
    assert.ok(!content.includes("/studies/paper-city"));
  }
});

test("concept terms are discoverable on the main reading surfaces", async () => {
  for (const [path, term] of [
    ["/", "timestral"],
    ["/data", "time-series"],
    ["/data/sunspots", "forecast-origin"],
    ["/studies/eclipse", "solar-irradiance"],
    ["/studies/little-prince", "recurrence"],
    ["/notes/recession-rate-distortion", "rate-distortion"],
    ["/colophon", "coverage"],
  ]) {
    const response = await fetch(new URL(path, base));
    assert.equal(response.status, 200, path);
    const html = await response.text();
    assert.ok(html.includes(`data-concept="${term}"`), path);
    assert.match(html, /<dialog[^>]*data-concept-guide/);
    assert.doesNotMatch(html, /<dialog[^>]*\sopen(?:=|\s|>)/);
  }
});

test("the Aral Sea study serves dated imagery, basin areas and a separately dated depth survey", async () => {
  const path = "/studies/aral-sea";
  const page = await fetch(new URL(path, base));
  assert.equal(page.status, 200);
  assert.match(await page.text(), /The shrinking Aral Sea/);
  const manifest = await fetch(new URL(`${path}/frames.json`, base));
  assert.equal(manifest.status, 200);
  const { frames, width, height, resolutionMeters } = await manifest.json();
  assert.ok(frames.length >= 5);
  assert.equal(resolutionMeters, 240);
  assert.ok(width > 1000 && height > 1000);
  for (const [index, frame] of frames.entries()) {
    assert.match(frame.first, new RegExp(`^${frame.year}-`));
    assert.match(frame.last, new RegExp(`^${frame.year}-`));
    assert.ok(frame.first <= frame.last);
    assert.ok(index === 0 || frames[index - 1].year < frame.year);
    assert.ok(frame.scenes.length > 0);
    assert.ok(frame.scenes.every(scene => frame.first <= scene.date && scene.date <= frame.last));
    for (const basin of ["north", "west", "east"]) {
      assert.ok(Number.isFinite(frame.area[basin]) && frame.area[basin] >= 0);
      assert.ok(frame.coverage[basin] >= 0.98 && frame.coverage[basin] <= 1);
    }
  }
  for (const file of [`${frames[0].year}-water.webp`, `${frames.at(-1).year}.webp`]) {
    const image = await fetch(new URL(`${path}/${file}`, base));
    assert.equal(image.status, 200);
    assert.match(image.headers.get("content-type"), /image\/webp/);
    const header = Buffer.from(await image.arrayBuffer()).subarray(8, 12);
    assert.equal(header.toString(), "WEBP");
  }
  const survey = await fetch(new URL(`${path}/depth-survey.json`, base));
  assert.equal(survey.status, 200);
  const depth = await survey.json();
  assert.equal(depth.observations.length, 27);
  assert.equal(depth.mapSamples.length, 10);
  assert.ok(depth.observations.every(obs => obs.date === "1980-06-30" && obs.depth > 0));
  const index = await fetch(new URL("/studies", base));
  assert.match(await index.text(), /href="\/studies\/aral-sea"/);
});
