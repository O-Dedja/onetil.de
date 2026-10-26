import { createHash } from "node:crypto";
import type { EvaluationMetric, ForecastPoint, ObservationPoint, SeriesArtifact } from "./types";

export const FORECAST_MODELS = ["chronos-2", "autoets", "autoarima", "seasonal-naive", "naive-drift"] as const;
export type ForecastModel = typeof FORECAST_MODELS[number];
export interface ForecastRequest { id: string; model: ForecastModel; origin: string; horizon: number }
export interface TrainingWindow { start: string; end: string; count: number; filledCount?: number; contextLimit?: number }
export interface InteractiveForecast {
  id: string;
  model: ForecastModel;
  modelVersion?: string;
  methodology: string;
  origin: string;
  forecast: ForecastPoint[];
  evaluation: EvaluationMetric[];
  training: TrainingWindow;
  quantileLevels: number[];
  comparison: { count: number; start?: string; end?: string };
  execution: "interactive" | "precomputed";
  computedAt?: string;
}

export class ForecastError extends Error {
  status: number;
  constructor(message: string, status = 400) { super(message); this.status = status; }
}

export function isDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

export function assertSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  if (request.headers.get("sec-fetch-site") === "cross-site") throw new ForecastError("Forecast requests must come from this website", 403);
  if (!origin) return; // Non-browser clients do not send Origin.
  let parsed: URL;
  try { parsed = new URL(origin); }
  catch { throw new ForecastError("Forecast requests must come from this website", 403); }
  const url = new URL(request.url);
  // Next's local bind address can be 0.0.0.0 even when the request was made
  // through localhost. Compare the actual HTTP Host too, not untrusted
  // forwarded-host headers. Browsers cannot forge Host or Sec-Fetch-Site.
  const host = request.headers.get("host");
  const matchesHost = host !== null && parsed.host === host && parsed.protocol === url.protocol;
  if (parsed.origin !== url.origin && !matchesHost) throw new ForecastError("Forecast requests must come from this website", 403);
}

export function parseForecastRequest(value: unknown): ForecastRequest {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new ForecastError("A forecast request is required");
  const input = value as Record<string, unknown>;
  if (typeof input.id !== "string" || input.id.length > 100 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(input.id)) throw new ForecastError("A valid dataset id is required");
  if (!FORECAST_MODELS.includes(input.model as ForecastModel)) throw new ForecastError("Choose a supported forecasting model");
  if (!isDate(input.origin)) throw new ForecastError("Origin must be a valid YYYY-MM-DD observation date");
  if (typeof input.horizon !== "number" || !Number.isInteger(input.horizon) || input.horizon < 1 || input.horizon > 120) throw new ForecastError("Forecast horizon must be an integer from 1 to 120");
  // Observations are always selected from the published dataset on the server.
  // Ignoring caller-supplied values would hide errors in clients, so reject them.
  if ("observations" in input || "frequency" in input) throw new ForecastError("Send the dataset id and origin, not observations or frequency");
  return { id: input.id, model: input.model as ForecastModel, origin: input.origin, horizon: input.horizon };
}

export function addPeriods(iso: string, frequency: string, count: number): string {
  const date = new Date(`${iso}T00:00:00Z`);
  if (frequency === "daily" || frequency === "weekly") date.setUTCDate(date.getUTCDate() + count * (frequency === "weekly" ? 7 : 1));
  else if (frequency === "monthly" || frequency === "quarterly") {
    date.setUTCDate(1);
    date.setUTCMonth(date.getUTCMonth() + count * (frequency === "quarterly" ? 3 : 1));
  } else if (frequency === "annual") date.setUTCFullYear(date.getUTCFullYear() + count);
  else throw new ForecastError(`Unsupported observation frequency: ${frequency}`, 422);
  return date.toISOString().slice(0, 10);
}

/** Forward fill model inputs only, never the displayed observations or outcomes. */
export function fillModelInput(points: ObservationPoint[], frequency: string): ObservationPoint[] {
  const filled: ObservationPoint[] = [];
  for (const point of points) {
    if (filled.length) {
      let next = addPeriods(filled[filled.length - 1].date, frequency, 1);
      while (next < point.date) {
        filled.push({ date: next, value: filled[filled.length - 1].value });
        if (filled.length > 100_000) throw new ForecastError("This history is too large for an interactive forecast", 422);
        next = addPeriods(next, frequency, 1);
      }
    }
    filled.push(point);
  }
  return filled;
}

export function seasonLength(frequency: string): number | undefined {
  return ({ monthly: 12, quarterly: 4, weekly: 52 } as Record<string, number>)[frequency];
}

const Z80 = 1.2815515655446008;
const round = (value: number) => Math.round(value * 10_000) / 10_000;
export function baselineForecast(model: "seasonal-naive" | "naive-drift", points: ObservationPoint[], frequency: string, horizon: number): ForecastPoint[] {
  const values = points.map(point => point.value);
  const count = values.length;
  if (count < 3) throw new ForecastError("At least three observations are needed before the forecast origin", 422);
  const last = values[count - 1];
  let sigma: number;
  let drift = 0;
  let season = 1;
  if (model === "seasonal-naive") {
    const supported = seasonLength(frequency);
    if (!supported) throw new ForecastError("Seasonal-naive requires a specified fixed season (monthly, quarterly, or weekly observations)", 422);
    season = supported;
    if (count <= season) throw new ForecastError(`Seasonal-naive needs more than ${season} calendar periods before the origin`, 422);
    sigma = Math.sqrt(values.slice(season).reduce((sum, value, index) => sum + (value - values[index]) ** 2, 0) / (count - season));
  } else {
    drift = (last - values[0]) / (count - 1);
    sigma = Math.sqrt(values.slice(1).reduce((sum, value, index) => sum + (value - values[index] - drift) ** 2, 0) / (count - 2));
  }
  return Array.from({ length: horizon }, (_, index) => {
    const step = index + 1;
    const cycles = Math.floor(index / season) + 1;
    const median = model === "naive-drift" ? last + step * drift : values[count + step - cycles * season - 1];
    const width = Z80 * sigma * Math.sqrt(model === "naive-drift" ? step * (1 + step / (count - 1)) : cycles);
    return { date: addPeriods(points[count - 1].date, frequency, step), median: round(median), lower: round(median - width), upper: round(median + width) };
  });
}

function compareForecast(forecast: ForecastPoint[], actual: ObservationPoint[], training: ObservationPoint[], frequency: string) {
  const byDate = new Map(actual.map(point => [point.date, point.value]));
  const pairs = forecast.filter(point => byDate.has(point.date));
  if (!pairs.length) return { evaluation: [], comparison: { count: 0 } };
  const errors = pairs.map(point => Math.abs(point.median - byDate.get(point.date)!));
  const mae = errors.reduce((sum, value) => sum + value, 0) / pairs.length;
  const rmse = Math.sqrt(errors.reduce((sum, value) => sum + value ** 2, 0) / pairs.length);
  const coverage = pairs.filter(point => byDate.get(point.date)! >= point.lower && byDate.get(point.date)! <= point.upper).length / pairs.length;
  const evaluation: EvaluationMetric[] = [
    { metric: "MAE", value: round(mae), description: `Mean absolute error on ${pairs.length} actual observations after this origin.` },
    { metric: "RMSE", value: round(rmse), description: "Root mean squared error on the same observed dates." },
    { metric: "coverage", value: round(coverage), description: `Share of ${pairs.length} actual observations inside this forecast's nominal 80% interval.` },
  ];
  const season = seasonLength(frequency) ?? 1;
  if (training.length > season) {
    const scale = training.slice(season).reduce((sum, point, index) => sum + Math.abs(point.value - training[index].value), 0) / (training.length - season);
    if (scale > 0) evaluation.push({ metric: "MASE", value: round(mae / scale), description: "Error divided by the training-only seasonal-naive scale, not a head-to-head model comparison." });
  }
  return { evaluation, comparison: { count: pairs.length, start: pairs[0].date, end: pairs[pairs.length - 1].date } };
}

export const SAVED_FORECAST_MODELS = ["chronos-2", "autoets", "autoarima"] as const;
export type SavedForecastModel = typeof SAVED_FORECAST_MODELS[number];
export interface SavedForecastEntry {
  model: SavedForecastModel;
  origin: string;
  forecast: ForecastPoint[];
  training: TrainingWindow;
  modelVersion: string;
  methodology: string;
  quantileLevels: number[];
  inputHash: string;
  computedAt: string;
}
export interface SavedForecastStore {
  schemaVersion: number;
  id: string;
  models: Partial<Record<SavedForecastModel, { entries: SavedForecastEntry[] }>>;
}
export interface ForecastCatalog {
  id: string;
  execution: "scheduled";
  models: {
    model: ForecastModel;
    mode: "native" | "precomputed";
    supported: boolean;
    origins: string[];
    maxHorizon: number;
    pending: boolean;
    checkpoints: { origin: string; maxHorizon: number; computedAt: string }[];
  }[];
}

/** Shared with Python: cadence + newline, then ISO date/tab/float64 big-endian
 * hexadecimal lines, with no trailing newline. This avoids JSON's different
 * Python/JavaScript representations of integers, signed zero and exponents.
 */
export function sourceInputHash(frequency: string, points: ObservationPoint[]): string {
  const hash = createHash("sha256").update(`${frequency}\n`);
  const bytes = new ArrayBuffer(8);
  const view = new DataView(bytes);
  points.forEach((point, index) => {
    view.setFloat64(0, point.value, false);
    const hex = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
    hash.update(`${index ? "\n" : ""}${point.date}\t${hex}`);
  });
  return hash.digest("hex");
}

// The bundled registry is immutable for a deployment. Compute requested prefix
// hashes in a single linear pass, then reuse them across models and requests.
const sourceHashCache = new WeakMap<SeriesArtifact, Map<string, string>>();
function hashesAtOrigins(series: SeriesArtifact, origins: Set<string>): Map<string, string> {
  const cached = sourceHashCache.get(series) ?? new Map<string, string>();
  sourceHashCache.set(series, cached);
  const missing = new Set([...origins].filter(origin => !cached.has(origin)));
  if (!missing.size) return cached;
  const hash = createHash("sha256").update(`${series.provenance.frequency}\n`);
  const bytes = new ArrayBuffer(8);
  const view = new DataView(bytes);
  for (const [index, point] of series.observations.entries()) {
    view.setFloat64(0, point.value, false);
    const hex = Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
    hash.update(`${index ? "\n" : ""}${point.date}\t${hex}`);
    if (missing.delete(point.date)) cached.set(point.date, hash.copy().digest("hex"));
    if (!missing.size) break;
  }
  return cached;
}

function validSavedEntries(series: SeriesArtifact, store: SavedForecastStore | null, model: SavedForecastModel): SavedForecastEntry[] {
  if (!store || store.schemaVersion !== 1 || store.id !== series.id) return [];
  const entries = store.models?.[model]?.entries;
  if (!Array.isArray(entries)) return [];
  const hashes = hashesAtOrigins(series, new Set(entries.filter(entry => isDate(entry.origin)).map(entry => entry.origin)));
  const first = series.observations[0]?.date;
  return entries.filter(entry => {
    if (entry.model !== model || !isDate(entry.origin) || !/^[a-f0-9]{64}$/.test(entry.inputHash) || hashes.get(entry.origin) !== entry.inputHash) return false;
    const training = entry.training;
    if (!training || !isDate(training.start) || training.start < first || training.start > entry.origin || training.end !== entry.origin || !Number.isInteger(training.count) || training.count < 3 || training.count > series.observations.length) return false;
    if (typeof entry.modelVersion !== "string" || !entry.modelVersion || typeof entry.methodology !== "string" || !Number.isFinite(Date.parse(entry.computedAt))) return false;
    if (!Array.isArray(entry.quantileLevels) || entry.quantileLevels.length !== 3 || entry.quantileLevels.some((value, index) => value !== [0.1, 0.5, 0.9][index])) return false;
    return Array.isArray(entry.forecast) && entry.forecast.length > 0 && entry.forecast.length <= 120 && entry.forecast.every((point, index) =>
      point.date === addPeriods(entry.origin, series.provenance.frequency, index + 1) &&
      [point.lower, point.median, point.upper].every(Number.isFinite) && point.lower <= point.median && point.median <= point.upper);
  }).sort((a, b) => a.origin.localeCompare(b.origin));
}

export function forecastCatalog(series: SeriesArtifact, store: SavedForecastStore | null): ForecastCatalog {
  return {
    id: series.id,
    execution: "scheduled",
    models: FORECAST_MODELS.map(model => {
      const native = model === "naive-drift" || model === "seasonal-naive";
      const supported = model !== "seasonal-naive" || seasonLength(series.provenance.frequency) !== undefined;
      const entries = native ? [] : validSavedEntries(series, store, model);
      return {
        model, mode: native ? "native" : "precomputed", supported,
        origins: entries.map(entry => entry.origin),
        maxHorizon: entries.length ? Math.min(...entries.map(entry => entry.forecast.length)) : 120,
        pending: !native && !entries.length,
        checkpoints: entries.map(entry => ({ origin: entry.origin, maxHorizon: entry.forecast.length, computedAt: entry.computedAt })),
      };
    }),
  };
}

/** Select a saved result exactly; never move the requested cutoff silently. */
export function savedForecast(series: SeriesArtifact, request: ForecastRequest, store: SavedForecastStore | null): InteractiveForecast {
  const entries = validSavedEntries(series, store, request.model as SavedForecastModel);
  if (!entries.length) throw new ForecastError("Saved forecasts for this model are awaiting the next scheduled computation on GitHub. Please choose a baseline or return after the refresh.", 503);
  const entry = entries.find(candidate => candidate.origin === request.origin);
  if (!entry) {
    const requestedTime = Date.parse(request.origin);
    const nearest = entries.reduce((a, b) => Math.abs(Date.parse(a.origin) - requestedTime) <= Math.abs(Date.parse(b.origin) - requestedTime) ? a : b);
    throw new ForecastError(`No saved forecast starts on this date. Choose an available origin; the nearest is ${nearest.origin}.`, 409);
  }
  if (request.horizon > entry.forecast.length) throw new ForecastError(`This saved forecast provides up to ${entry.forecast.length} steps. Choose a shorter horizon.`, 422);
  const forecast = entry.forecast.slice(0, request.horizon);
  const index = series.observations.findIndex(point => point.date === request.origin);
  const training = fillModelInput(series.observations.slice(0, index + 1).filter(point => point.date >= entry.training.start), series.provenance.frequency);
  return {
    id: series.id, model: request.model, modelVersion: entry.modelVersion,
    methodology: entry.methodology, origin: entry.origin, forecast, training: entry.training,
    quantileLevels: entry.quantileLevels, execution: "precomputed", computedAt: entry.computedAt,
    ...compareForecast(forecast, series.observations.slice(index + 1), training, series.provenance.frequency),
  };
}

/** Native models can fit any observed origin; heavier models use saved results. */
export async function interactiveForecast(series: SeriesArtifact, request: ForecastRequest, store: SavedForecastStore | null = null): Promise<InteractiveForecast> {
  const index = series.observations.findIndex(point => point.date === request.origin);
  if (index < 0) throw new ForecastError("Choose an origin from this dataset's observation dates", 422);
  const prefix = series.observations.slice(0, index + 1);
  if (prefix.length < 3) throw new ForecastError("At least three observations are needed before the forecast origin", 422);
  if (request.model !== "naive-drift" && request.model !== "seasonal-naive") return savedForecast(series, request, store);
  const frequency = series.provenance.frequency;
  // Bound CPU and memory on Workers; disclose the exact fitted window.
  const modelInput = fillModelInput(prefix.slice(-8192), frequency).slice(-8192);
  const forecast = baselineForecast(request.model, modelInput, frequency, request.horizon);
  const observedCount = prefix.filter(point => point.date >= modelInput[0].date).length;
  const training = { start: modelInput[0].date, end: request.origin, count: observedCount, filledCount: modelInput.length - observedCount, contextLimit: 8192 };
  return {
    id: series.id, model: request.model, modelVersion: request.model === "seasonal-naive" ? "1.0.1" : "1.0.0",
    methodology: "Interactive baseline fitted only at or before the selected origin. Missing dates are forward-filled for model input only; comparison metrics use actual observed outcomes. Nominal Gaussian intervals are not a guarantee of calibration.",
    origin: request.origin, forecast, training, quantileLevels: [0.1, 0.5, 0.9], execution: "interactive",
    ...compareForecast(forecast, series.observations.slice(index + 1), modelInput, frequency),
  };
}
