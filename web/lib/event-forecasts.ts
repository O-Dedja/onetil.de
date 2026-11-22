export const topics = {
  claims: {
    label: "Jobless claims", cadence: "Weekly", series: "Initial claims", signal: "Continuing claims",
    unit: "claims", targetUrl: "https://fred.stlouisfed.org/series/ICSA", signalUrl: "https://fred.stlouisfed.org/series/CCSA",
    source: "U.S. Department of Labor via FRED", signalUnit: "claims",
    method: "Match weekly changes in initial and continuing claims. Continuing claims enter with a one-week lag. Apply each matching week’s subsequent change in initial claims to the latest count.",
  },
  inflation: {
    label: "Inflation", cadence: "Monthly", series: "Monthly CPI change", signal: "Core CPI change",
    unit: "%", targetUrl: "https://data.bls.gov/timeseries/CUSR0000SA0", signalUrl: "https://data.bls.gov/timeseries/CUSR0000SA0L1E",
    source: "U.S. Bureau of Labor Statistics", signalUnit: "%",
    method: "Match the monthly changes in headline and core consumer prices, both seasonally adjusted. Core CPI excludes food and energy. Use the following month’s headline inflation in each match, rounded to one decimal as in the release.",
  },
  unemployment: {
    label: "Unemployment", cadence: "Monthly", series: "Unemployment rate", signal: "Labor force participation",
    unit: "%", targetUrl: "https://data.bls.gov/timeseries/LNS14000000", signalUrl: "https://data.bls.gov/timeseries/LNS11300000",
    source: "U.S. Bureau of Labor Statistics", signalUnit: "%",
    method: "Match monthly changes in the seasonally adjusted unemployment and labor force participation rates. Apply the subsequent unemployment-rate change from each matching month to the latest reading.",
  },
} as const;

export type Topic = keyof typeof topics;
export const topicIds = Object.keys(topics) as Topic[];
export type Reading = [string, number];
type Evidence = {
  probability: number; matches: number; count: number; available: number; recent: Reading[];
  origin: string; signalDate: string; signalValue: number;
};
export type Snapshot = {
  at: string; market: number; bid: number; ask: number; combined: number; evidence: Evidence;
  ladder: { ticker: string; strike: number; bid: number; ask: number; market: number }[];
};
export type Question = {
  topic: Topic; ticker: string; period: string; close: string; strike: number;
  rule: string; additionalRules: string; latest: Snapshot; first: Snapshot;
  settlement: { result: "yes" | "no" | "void"; value: string | null; checked: string } | null;
};
export type Check = { at: string; issue: string | null };
export type EventRecord = { questions: Question[]; checks: Record<Topic, Check>; marketWeight: number };

export function reading(topic: Topic, n: number) {
  return topic === "claims" ? n.toLocaleString("en-US") : n.toFixed(1).replace("-", "−") + "%";
}
export function questionTitle(q: Pick<Question, "topic" | "strike">) {
  const line = reading(q.topic, q.strike);
  if (q.topic === "claims") return `Will initial jobless claims reach ${line}?`;
  if (q.topic === "inflation") return `Will monthly inflation come in above ${line}?`;
  return `Will unemployment be above ${line}?`;
}
export function dateLabel(iso: string, monthly = false) {
  return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", year: "numeric", month: "short", ...(monthly ? {} : { day: "numeric" }) }).format(new Date(iso));
}
export function periodLabel(q: Pick<Question, "topic" | "period">) {
  return q.topic === "claims" ? "Week ending " + dateLabel(q.period) : dateLabel(q.period, true);
}
export function stamp(iso: string) {
  return dateLabel(iso) + " · " + iso.slice(11, 16) + " UTC";
}
export function percent(p: number) {
  return (p * 100).toLocaleString("en-US", { maximumFractionDigits: 1 }) + "%";
}
export function brier(p: number, yes: boolean) {
  return (p - Number(yes)) ** 2;
}

export type PublishedQuestion = Pick<Question, "topic" | "period" | "ticker" | "close" | "strike" | "rule" | "additionalRules" | "settlement"> & { latest: Snapshot };
export type ScoreRow = Pick<Question, "topic" | "period" | "strike" | "ticker" | "settlement"> & {
  at: string; market: number; combined: number;
};
