import assert from 'node:assert/strict';
import test from 'node:test';
import { addPeriods, assertSameOrigin, baselineForecast, fillModelInput, interactiveForecast, parseForecastRequest, requestModelService } from '../lib/forecasting.ts';

const observations = Array.from({ length: 36 }, (_, index) => ({ date: addPeriods('2020-01-01', 'monthly', index), value: 20 + index + Math.sin(index) * 2 }));
const series = { id: 'test', provenance: { frequency: 'monthly' }, observations };
const input = { id: 'test', model: 'naive-drift', origin: observations[20].date, horizon: 6 };
const neverBackend = () => { throw new Error('Native models must not use an external service'); };

test('native historical forecasting never trains on later outcomes', async () => {
  const original = await interactiveForecast(series, input, neverBackend);
  const changedFuture = { ...series, observations: observations.map((point, index) => ({ ...point, value: index <= 20 ? point.value : point.value * 100 })) };
  const changed = await interactiveForecast(changedFuture, input, neverBackend);
  assert.deepEqual(original.forecast, changed.forecast);
  assert.notDeepEqual(original.evaluation, changed.evaluation);
  assert.equal(original.training.end, input.origin);
  assert.equal(original.training.count, 21);
  assert.equal(original.comparison.count, 6);
  assert.ok(original.forecast.every(point => point.date > input.origin));
});

test('remote models receive exactly the server-owned prefix, never later actuals', async () => {
  const result = await interactiveForecast(series, { ...input, model: 'chronos-2' }, async request => {
    assert.deepEqual(request.observations, observations.slice(0, 21));
    assert.equal(request.frequency, 'monthly');
    return { model: 'chronos-2', origin: input.origin, training: { start: observations[0].date, end: input.origin, count: 21 }, forecast: baselineForecast('naive-drift', request.observations, request.frequency, request.horizon) };
  });
  assert.equal(result.model, 'chronos-2');
  assert.equal(result.comparison.count, 6);
});

test('model-input gap fills are never scored as actual outcomes', async () => {
  const missing = { ...series, observations: observations.filter((point, index) => index !== 22) };
  const result = await interactiveForecast(missing, input, neverBackend);
  assert.equal(result.comparison.count, 5);
  const native = fillModelInput([observations[0], observations[2]], 'monthly');
  assert.equal(native.length, 3);
  assert.deepEqual(native[1], { date: observations[1].date, value: observations[0].value });
});

test('baseline formulas and dates match hand-verified engine examples', () => {
  const linear = [0, 1, 2].map(index => ({ date: addPeriods('2020-01-01', 'daily', index), value: index + 1 }));
  const drift = baselineForecast('naive-drift', linear, 'daily', 2);
  assert.deepEqual(drift, [{ date: '2020-01-04', median: 4, lower: 4, upper: 4 }, { date: '2020-01-05', median: 5, lower: 5, upper: 5 }]);
  const seasonal = Array.from({ length: 24 }, (_, index) => ({ date: addPeriods('2020-01-01', 'monthly', index), value: index < 12 ? index : index - 11 }));
  const projected = baselineForecast('seasonal-naive', seasonal, 'monthly', 13);
  assert.equal(projected[0].median, 1);
  assert.equal(projected[0].lower, -0.2816);
  assert.equal(projected[0].upper, 2.2816);
  assert.equal(projected[12].lower, -0.8124);
  assert.equal(projected[12].date, '2023-01-01');
  assert.equal(addPeriods('0622-01-01', 'annual', 1), '0623-01-01');
});

test('requests reject fabricated dates, data injection, unsupported models and unbounded horizons', async () => {
  for (const bad of [{ ...input, origin: '2020-02-31' }, { ...input, horizon: 0 }, { ...input, horizon: 121 }, { ...input, horizon: 2.5 }, { ...input, model: 'fake' }, { ...input, observations: [] }, { ...input, frequency: 'daily' }, { ...input, id: '../secret' }]) {
    assert.throws(() => parseForecastRequest(bad));
  }
  await assert.rejects(interactiveForecast(series, { ...input, origin: '2020-01-15' }, neverBackend), /observation dates/);
  await assert.rejects(interactiveForecast(series, { ...input, origin: observations[1].date }, neverBackend), /three observations/);
});

test('service cannot silently substitute another model, origin, dates or invalid bands', async () => {
  const forecast = baselineForecast('naive-drift', observations.slice(0, 21), 'monthly', 6);
  const valid = { model: 'chronos-2', origin: input.origin, training: { start: observations[0].date, end: input.origin, count: 21 }, forecast };
  const request = { ...input, model: 'chronos-2' };
  for (const invalid of [{ ...valid, model: 'naive-drift' }, { ...valid, origin: observations[21].date }, { ...valid, forecast: forecast.slice(1) }, { ...valid, forecast: forecast.map(point => ({ ...point, lower: point.upper + 1 })) }, { ...valid, training: { ...valid.training, end: observations[21].date } }]) {
    await assert.rejects(interactiveForecast(series, request, async () => invalid));
  }
});

test('an unavailable Chronos service is reported, never replaced by a baseline', async () => {
  const saved = process.env.FORECAST_SERVICE_URL;
  delete process.env.FORECAST_SERVICE_URL;
  try {
    await assert.rejects(requestModelService({ model: 'chronos-2', origin: observations.at(-1).date, frequency: 'monthly', horizon: 6, observations }), error => error.status === 503 && /not configured/.test(error.message));
  } finally {
    if (saved === undefined) delete process.env.FORECAST_SERVICE_URL;
    else process.env.FORECAST_SERVICE_URL = saved;
  }
});


test('same-origin browser requests work through a Next bind host while cross-site calls stay rejected', () => {
  assert.doesNotThrow(() => assertSameOrigin(new Request('http://0.0.0.0:3010/api/forecast', { headers: { Origin: 'http://localhost:3010', Host: 'localhost:3010', 'Sec-Fetch-Site': 'same-origin' } })));
  assert.throws(() => assertSameOrigin(new Request('https://onetil.de/api/forecast', { headers: { Origin: 'https://other.example', Host: 'onetil.de', 'Sec-Fetch-Site': 'cross-site' } })), /this website/);
  assert.throws(() => assertSameOrigin(new Request('https://onetil.de/api/forecast', { headers: { Origin: 'https://other.example', Host: 'onetil.de', 'X-Forwarded-Host': 'other.example' } })), /this website/);
  assert.throws(() => assertSameOrigin(new Request('https://onetil.de/api/forecast', { headers: { Origin: 'null', Host: 'onetil.de' } })), /this website/);
});

test('long daily histories disclose a bounded past-only fitting window', async () => {
  const points = Array.from({ length: 9000 }, (_, index) => ({ date: addPeriods('1990-01-01', 'daily', index), value: 10 + index / 100 }));
  const daily = { id: 'long-history', provenance: { frequency: 'daily' }, observations: points };
  const originIndex = 8500;
  const result = await interactiveForecast(daily, { id: daily.id, model: 'naive-drift', origin: points[originIndex].date, horizon: 4 }, neverBackend);
  assert.equal(result.training.count, 8192);
  assert.equal(result.training.contextLimit, 8192);
  assert.equal(result.training.start, points[originIndex + 1 - 8192].date);
  assert.equal(result.training.end, points[originIndex].date);
  assert.equal(result.comparison.count, 4);
});
