import catalog from "../../data/forecast-labs.json";
import type { MetadataRoute } from "next";
import { listNoteSlugs } from "@/lib/mdx";
import { listSeries } from "@/lib/data";

const BASE = "https://onetil.de";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [slugs, series] = await Promise.all([listNoteSlugs(), listSeries()]);

  return [
    { url: BASE, changeFrequency: "weekly", priority: 1 },
    { url: `${BASE}/notes`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/data`, changeFrequency: "weekly", priority: 0.8 },
    { url: `${BASE}/studies`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/studies/primes`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/studies/macro-monitor`, changeFrequency: "daily", priority: 0.8 },
    { url: `${BASE}/studies/little-prince`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/studies/aral-sea`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${BASE}/studies/eclipse`, changeFrequency: "monthly", priority: 0.8 },
    ...Object.values(catalog).map(lab=>({url:BASE+lab.href,changeFrequency:lab.frequency==='hourly'?'hourly' as const:'daily' as const,priority:0.8})),
    { url: `${BASE}/colophon`, changeFrequency: "monthly", priority: 0.5 },
    ...slugs.map((slug) => ({
      url: `${BASE}/notes/${slug}`,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
    ...series.map((s) => ({
      url: `${BASE}/data/${s.id}`,
      changeFrequency: "weekly" as const,
      priority: 0.6,
    })),
  ];
}
