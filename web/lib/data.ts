import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { SeriesArtifact } from "./types";

/**
 * `data/registry` lives at the repo root, not inside `web/`, because
 * it is written by the Python engine and read by the site — putting
 * it under either side would misstate who owns it. See
 * docs/architecture.md for the full data flow.
 */
const REGISTRY_DIR = path.join(process.cwd(), "..", "data", "registry");

export async function listSeries(): Promise<SeriesArtifact[]> {
  let files: string[];
  try {
    files = await readdir(REGISTRY_DIR);
  } catch {
    return [];
  }

  const artifacts = await Promise.all(
    files
      .filter((file) => file.endsWith(".json"))
      .map(async (file) => {
        const raw = await readFile(path.join(REGISTRY_DIR, file), "utf-8");
        return JSON.parse(raw) as SeriesArtifact;
      })
  );

  return artifacts.sort((a, b) => a.title.localeCompare(b.title));
}

export async function getSeries(id: string): Promise<SeriesArtifact | null> {
  try {
    const raw = await readFile(path.join(REGISTRY_DIR, `${id}.json`), "utf-8");
    return JSON.parse(raw) as SeriesArtifact;
  } catch {
    return null;
  }
}
