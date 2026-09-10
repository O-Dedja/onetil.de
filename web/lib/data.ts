import { readFile, readdir, stat } from "node:fs/promises";
import path from "node:path";
import type { SeriesArtifact } from "./types";

const REGISTRY_DIR = process.env.DATA_REGISTRY_DIR || 
  (process.cwd().endsWith("web") 
    ? path.join(process.cwd(), "..", "data", "registry") 
    : path.join(process.cwd(), "data", "registry"));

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
