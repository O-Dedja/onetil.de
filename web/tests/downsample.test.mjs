import test from 'node:test';
import assert from 'node:assert/strict';
import { downsampleLTTB, sliceAndDownsample } from '../lib/downsample.ts';

const points = Array.from({ length: 10_000 }, (_, index) => ({
  date: new Date(Date.UTC(2000, 0, index + 1)).toISOString().slice(0, 10),
  value: index === 5000 ? 100 : Math.sin(index / 100),
}));

test('lossy rendering retains endpoints, a single prominent peak, and date order', () => {
  const sampled = downsampleLTTB(points, 100);
  assert.equal(sampled.length, 100);
  assert.equal(sampled[0], points[0]);
  assert.equal(sampled.at(-1), points.at(-1));
  assert.ok(sampled.includes(points[5000]));
  assert.ok(sampled.every((point, index) => index === 0 || point.date > sampled[index - 1].date));
  assert.equal(points.length, 10000);
});

test('small thresholds stay bounded without indexing beyond the original series', () => {
  assert.deepEqual(downsampleLTTB(points, 0), []);
  assert.deepEqual(downsampleLTTB(points, 1), [points[0]]);
  assert.deepEqual(downsampleLTTB(points, 2), [points[0], points.at(-1)]);
  assert.deepEqual(downsampleLTTB([], 2), []);
});

test('zoom uses only observations in the selected window before downsampling', () => {
  const selected = sliceAndDownsample(points, new Date(points[5000].date), new Date(points[5010].date), 20);
  assert.deepEqual(selected, points.slice(5000, 5011));
});
