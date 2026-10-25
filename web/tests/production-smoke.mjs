import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";

// Exercise the actual built deployment, including bundled data and the API.
const base = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";

for (const route of ["/", "/data", "/data/sunspots", "/notes", "/notes/recession-rate-distortion", "/colophon"]) {
  test(`production content: ${route}`, async () => {
    const response = await fetch(new URL(route, base));
    assert.equal(response.status, 200);
    const html = await response.text();
    assert.match(html, /onetil/i);
    assert.doesNotMatch(html, /The registry is empty|Internal Server Error|Application error/);
  });
}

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

test("forecast endpoint never launches an on-demand model", async () => {
  const response = await fetch(new URL("/api/forecast", base), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "chronos-2", observations: [] }),
  });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "GET");
});

test("unknown pages return a real 404", async () => {
  for (const route of ["/data/does-not-exist", "/notes/does-not-exist"]) {
    assert.equal((await fetch(new URL(route, base))).status, 404);
  }
});
