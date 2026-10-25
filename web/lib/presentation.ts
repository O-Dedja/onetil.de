import type { SeriesArtifact } from "./types";

const categories: Record<string, string> = {
  sunspots: "Sun & space",
  "geomagnetic-kp-index": "Sun & space",
  "co2-mauna-loa": "Atmosphere",
  "nile-water-level": "Water",
  "germany-electricity-demand": "Energy",
  "earthquakes-m2-5": "Earth",
};

export function categoryFor(id: string): string {
  return categories[id] ?? "Other phenomena";
}

export function formatValue(value: number): string {
  return new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }).format(value);
}

export function formatDate(iso: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric", month: "short", year: "numeric", timeZone: "UTC",
  }).format(new Date(iso));
}

export function isHistorical(series: SeriesArtifact): boolean {
  return series.id === "nile-water-level";
}

export function intervalLabel(series: SeriesArtifact): string {
  const quantiles = series.forecastMeta?.quantileLevels ?? [];
  return quantiles.length > 1
    ? `${Math.round((Math.max(...quantiles) - Math.min(...quantiles)) * 100)}% prediction interval`
    : "Prediction interval";
}
