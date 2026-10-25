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

interface BackendResult { model: string; modelVersion?: string; methodology?: string; origin?: string; forecast: ForecastPoint[]; training: TrainingWindow }
type Backend = (request: { model: ForecastModel; origin: string; observations: ObservationPoint[]; frequency: string; horizon: number }) => Promise<BackendResult>;

/** The request never selects or supplies model input after the origin. */
export async function interactiveForecast(series: SeriesArtifact, request: ForecastRequest, backend: Backend): Promise<InteractiveForecast> {
  const index = series.observations.findIndex(point => point.date === request.origin);
  if (index < 0) throw new ForecastError("Choose an origin from this dataset's observation dates", 422);
  const prefix = series.observations.slice(0, index + 1);
  if (prefix.length < 3) throw new ForecastError("At least three observations are needed before the forecast origin", 422);
  const frequency = series.provenance.frequency;
  let modelInput: ObservationPoint[];
  let forecast: ForecastPoint[];
  let training: TrainingWindow;
  let modelVersion: string | undefined;
  let methodology = "Interactive experiment fitted only at or before the selected origin. Missing dates are forward-filled for model input only; comparison metrics use actual observed outcomes. Nominal Gaussian intervals are not a guarantee of calibration.";
  if (request.model === "naive-drift" || request.model === "seasonal-naive") {
    // Bound CPU and memory on Workers; disclose the exact fitted window.
    // Keep at most 8,192 calendar periods, not two centuries of solar data.
    modelInput = fillModelInput(prefix.slice(-8192), frequency).slice(-8192);
    forecast = baselineForecast(request.model, modelInput, frequency, request.horizon);
    modelVersion = request.model === "seasonal-naive" ? "1.0.1" : "1.0.0";
    const observedCount = prefix.filter(point => point.date >= modelInput[0].date).length;
    training = { start: modelInput[0].date, end: request.origin, count: observedCount, filledCount: modelInput.length - observedCount, contextLimit: 8192 };
  } else {
    const result = await backend({ model: request.model, origin: request.origin, frequency, horizon: request.horizon, observations: prefix });
    if (result.model !== request.model || result.origin !== undefined && result.origin !== request.origin) throw new ForecastError("The model service returned a different model or origin", 502);
    forecast = result.forecast;
    training = result.training;
    if (typeof result.modelVersion === "string") modelVersion = result.modelVersion;
    if (typeof result.methodology === "string") methodology = result.methodology;
    if (!training || !isDate(training.start) || training.start < prefix[0].date || training.start > request.origin || training.end !== request.origin || !Number.isInteger(training.count) || training.count < 3 || training.count > 100_000) throw new ForecastError("The model service returned an invalid training window", 502);
    modelInput = fillModelInput(prefix.filter(point => point.date >= training.start), frequency);
  }
  if (!Array.isArray(forecast) || forecast.length !== request.horizon || forecast.some((point, i) => point.date !== addPeriods(request.origin, frequency, i + 1) || ![point.lower, point.median, point.upper].every(Number.isFinite) || point.lower > point.median || point.median > point.upper)) throw new ForecastError("The model service returned invalid forecast values or dates", 502);
  const actual = series.observations.slice(index + 1);
  const usedTraining = modelInput.filter(point => point.date >= training.start);
  return { id: series.id, model: request.model, modelVersion, methodology, origin: request.origin, forecast, training, quantileLevels: [0.1, 0.5, 0.9], ...compareForecast(forecast, actual, usedTraining, frequency) };
}

export async function requestModelService(request: Parameters<Backend>[0]): Promise<BackendResult> {
  const serviceUrl = process.env.FORECAST_SERVICE_URL;
  if (!serviceUrl) throw new ForecastError("The forecasting service is not configured. Chronos-2 and automated models require the Python forecasting backend.", 503);
  const url = new URL(serviceUrl);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))) throw new ForecastError("The forecasting service requires HTTPS", 503);
  const token = process.env.FORECAST_SERVICE_TOKEN;
  let response: Response;
  try {
    response = await fetch(new URL("forecast", serviceUrl.endsWith("/") ? serviceUrl : `${serviceUrl}/`), {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(request),
      signal: AbortSignal.timeout(120_000),
    });
  } catch {
    throw new ForecastError("The forecasting service could not be reached. Please try again shortly.", 503);
  }
  if (!response.ok) {
    const message = await response.json().catch(() => ({})) as { error?: string };
    throw new ForecastError(message.error || "The forecasting service could not produce this model", [400, 422, 429, 503].includes(response.status) ? response.status : 502);
  }
  try { return await response.json() as BackendResult; }
  catch { throw new ForecastError("The forecasting service returned an unreadable result", 502); }
}
