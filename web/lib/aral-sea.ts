export const BASINS = ["north", "west", "east"] as const;
export type Basin = (typeof BASINS)[number];
export const BASIN_LABELS = { north: "North Aral", west: "West basin", east: "East basin" };

export type AralFrame = {
  year: number;
  first: string;
  last: string;
  area: Record<Basin, number>;
  coverage: Record<Basin, number>;
  scenes: { id: string; date: string }[];
};

export type AralSurvey = {
  date: string;
  sample: string;
  latitude: number;
  longitude: number;
  depth: number;
  x: number;
  y: number;
};

export const ARAL_ASSETS = "/studies/aral-sea";
const short = new Intl.DateTimeFormat("en", { dateStyle: "medium", timeZone: "UTC" });
export function aralDate(iso: string) {
  return short.format(new Date(iso));
}

export function aralDateRange(first: string, last: string) {
  if (first === last) return aralDate(first);
  // ICU releases use different spaces around the separator.
  return short.formatRange(new Date(first), new Date(last)).replace(/\s/g, " ");
}
