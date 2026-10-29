import assert from "node:assert/strict";
import { test } from "node:test";
import { readFile } from "node:fs/promises";
import { clock, compareEclipse, eclipseCsv, integrate } from "../lib/eclipse.ts";

const study = JSON.parse(await readFile(new URL("../content/studies/eclipse.json", import.meta.url), "utf8"));
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-7, `${actual} != ${expected}`);

test("published study has complete aligned days and immutable source provenance", () => {
  assert.equal(study.sourceSha256, "03cc10f00e25675370148b450f9bcc45e80f94f50924026b42c2515699889637");
  assert.equal(study.sourceBytes, 4828678);
  for (const points of Object.values(study.days)) {
    assert.equal(points.length, 144);
    assert.deepEqual(points.map(p => p[0]), Array.from({ length: 144 }, (_, i) => i * 10));
    assert.ok(points.every(p => Number.isFinite(p[1]) && p[1] !== -9999));
  }
  assert.match(study.timeBasis, /unverified/);
});

test("energy integrates elapsed hours and retains negative contributions", () => {
  const points = [0, 10, 20, 30, 40, 50, 60].map(minute => ({ minute, deficit: -60 }));
  near(integrate(points, p => p.deficit), -60);
  assert.throws(() => integrate([{ minute: 0 }, { minute: 20 }], () => 60), /sampling gap/);
});

test("raw comparison reproduces an independently summed three-hour energy difference", () => {
  const result = compareEclipse(study, "mean", false);
  const day = date => study.days[date].filter(([m]) => m >= 540 && m <= 720).map(([, v]) => v);
  const sum = values => (values[0] / 2 + values.at(-1) / 2 + values.slice(1, -1).reduce((s, v) => s + v, 0)) / 6;
  const expected = (sum(day("2015-03-18")) + sum(day("2015-03-19"))) / 2 - sum(day("2015-03-20"));
  near(result.deficitEnergy, expected);
  near(result.deficitEnergy, 443.8541666666665);
  assert.equal(result.maximum.minute, 650);
});

test("target-window values cannot leak into the outside-window fitted scale", () => {
  const changed = structuredClone(study);
  changed.days["2015-03-20"] = changed.days["2015-03-20"].map(([m, v]) => [m, m >= 540 && m <= 720 ? v + 500 : v]);
  const original = compareEclipse(study);
  const altered = compareEclipse(changed);
  near(original.scale, altered.scale);
  near(original.outsideRmse, altered.outsideRmse);
  near(altered.deficitEnergy, original.deficitEnergy - 1500);
  assert.ok(altered.deficitEnergy < 0, "Negative results must not be clipped");
});

test("placebo uses only earlier reference observations and preserves its negative estimate", () => {
  const result = compareEclipse(study, "mean", true, true);
  assert.equal(result.target, "2015-03-19");
  assert.deepEqual(result.referenceDates, ["2015-03-18"]);
  assert.ok(result.deficitEnergy < 0);
  const changed = structuredClone(study);
  changed.days["2015-03-20"] = changed.days["2015-03-20"].map(([m]) => [m, 9999]);
  assert.deepEqual(compareEclipse(changed, "2015-03-19", true, true), result);
});

test("CSV includes all readings, the selected calculation and its clock/provenance limitations", () => {
  const result = compareEclipse(study, "2015-03-18", false);
  const csv = eclipseCsv(study, result, false);
  assert.equal(csv.trim().split("\r\n").length, 145);
  assert.match(csv, /source_sha256,time_basis/);
  assert.match(csv, /2015-03-20,10:50,140\.85/);
  assert.match(csv, /time zone and interval convention unverified/);
  assert.match(csv, /2015-03-18,none,09:00-12:00,1\.000000000/);
  assert.equal(clock(650), "10:50");
});
