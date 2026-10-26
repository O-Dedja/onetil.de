/**
 * The contract between the Python engine and the website.
 *
 * The engine (`engine/onetil_engine/contracts.py`) writes JSON files
 * matching `SeriesArtifact` to `data/registry/<id>.json`. Published pages read the bundled artifacts. Interactive forecasts use a
 * separate API contract that selects training data through a historical
 * origin and reads scheduled model results or computes a native baseline. Source
 * acquisition remains separate from visitor requests.
 *
 * Keep the two definitions in sync by hand. A schema validator (e.g.
 * JSON Schema generated from one side) is a reasonable future upgrade
 * once there is more than one consumer of this contract — introducing
 * it now would be solving a problem this project does not have yet.
 */

export interface ProvenanceMeta {
  source: string;
  sourceUrl?: string;
  datasetName: string;
  retrievedAt: string; // ISO 8601
  frequency: string; // e.g. "monthly", "quarterly"
  units: string;
  geography: string;
  transformation?: string;
  missingValueTreatment?: string;
}

export interface ForecastMeta {
  model: string;
  modelVersion: string;
  forecastHorizon: number;
  quantileLevels: number[];
  evaluationMethodology?: string;
}

export interface ObservationPoint {
  date: string; // ISO 8601 date
  value: number;
}

export interface ForecastPoint {
  date: string;
  median: number;
  lower: number;
  upper: number;
}

export interface EvaluationMetric {
  metric: string;
  value: number;
  description?: string;
}

export interface SeriesArtifact {
  id: string;
  title: string;
  summary: string;
  /** Set on fixtures that stand in for a live source — see docs/architecture.md */
  illustrative?: boolean;
  provenance: ProvenanceMeta;
  forecastMeta?: ForecastMeta | null;
  observations: ObservationPoint[];
  forecast?: ForecastPoint[];
  evaluation?: EvaluationMetric[];
}
