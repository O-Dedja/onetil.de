export const MACRO_PATH = "/studies/macro-monitor";
export type Frequency = "daily" | "weekly" | "monthly" | "quarterly";
export type Point = [date: string, value: number];
export type MacroSeries = {
  id: string;
  name: string;
  region: string;
  frequency: Frequency;
  unit: string;
  precision: number;
  source: string;
  sourceUrl: string;
  note: string;
  date: string;
  inputDate: string;
  periodEnd: string;
  value: number;
  earlier: string | null;
  change: number | null;
  changeUnit: string;
  percentile: number | null;
  checkedOn: string;
  firstSeenOn: string | null;
  lagDays: number;
  sourceOk: boolean;
  digest: string;
  preview: Point[];
};
export type MacroSnapshot = { checkedOn: string; series: MacroSeries[] };

const month = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "short", year: "numeric" });
const day = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });

export function macroDate(date: string, frequency: Frequency = "daily") {
  if (frequency === "quarterly") {
    return `Q${Math.ceil(Number(date.slice(5, 7)) / 3)} ${date.slice(0, 4)}`;
  }
  return (frequency === "monthly" ? month : day).format(new Date(date)).replaceAll("\u202f", " ");
}

export function macroValue(value: number, digits: number) {
  return value.toLocaleString("en-GB", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function macroMove(series: MacroSeries) {
  const value = series.change;
  if (value === null) return "—";
  const digits = series.changeUnit === "bp" || series.changeUnit === series.unit && series.precision === 0 ? 0 : 2;
  const shown = Math.abs(Number(value.toFixed(digits)));
  if (!shown && value) return `${value < 0 ? "−" : "+"}<${digits ? "0.01" : "1"}${series.changeUnit === "%" ? "%" : " " + series.changeUnit}`;
  const sign = value > 0 ? "+" : value < 0 ? "−" : "";
  return `${sign}${macroValue(shown, digits)}${series.changeUnit === "%" ? "%" : " " + series.changeUnit}`;
}

export function macroStatus(series: MacroSeries, today: string) {
  if (!series.sourceOk) return "Check failed";
  const age = (Date.parse(today) - Date.parse(series.periodEnd)) / 86_400_000;
  if (series.inputDate > series.date) return "Missing comparison";
  if (age > series.lagDays) return "Delayed";
  return series.firstSeenOn === today && series.frequency !== "daily" ? "New reading" : "";
}

export function orderMarket(a: MacroSeries, b: MacroSeries, today: string) {
  const score = (series: MacroSeries) => macroStatus(series, today) ? -1 : series.percentile ?? -1;
  return score(b) - score(a) || b.date.localeCompare(a.date) || a.name.localeCompare(b.name);
}

export function orderRelease(a: MacroSeries, b: MacroSeries, today: string) {
  const discovered = (series: MacroSeries) => series.firstSeenOn === today ? today : series.periodEnd;
  return discovered(b).localeCompare(discovered(a)) || a.name.localeCompare(b.name);
}
