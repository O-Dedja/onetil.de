import sunspots from "../../data/registry/sunspots.json";
import co2 from "../../data/registry/co2-mauna-loa.json";
import nile from "../../data/registry/nile-water-level.json";
import electricity from "../../data/registry/germany-electricity-demand.json";
import earthquakes from "../../data/registry/earthquakes-m2-5.json";
import geomagnetic from "../../data/registry/geomagnetic-kp-index.json";
import type { SeriesArtifact } from "./types";

// Bundle the published registry at build time. Workers have no checkout
// filesystem; a data-refresh commit is published by the next site build.
const registry: SeriesArtifact[] = [sunspots, co2, nile, electricity, earthquakes, geomagnetic];

export async function listSeries(): Promise<SeriesArtifact[]> {
  return [...registry].sort((a, b) => a.title.localeCompare(b.title, "en"));
}

export async function getSeries(id: string): Promise<SeriesArtifact | null> {
  return registry.find((series) => series.id === id) ?? null;
}
