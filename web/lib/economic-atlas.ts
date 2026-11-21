export type Series = Record<string, number>;
export type Economy = {id: string; mapId: string; name: string};
export type Release = {checked: string; retained: boolean; series: Record<string, Series>};
export type Atlas = {checked: string; economies: Economy[]; indicators: Partial<Record<Key, Release>>};

export const indicators = {
  prices: {
    label: 'Inflation', measure: 'Consumer price inflation', unit: 'Year-on-year change', cadence: 'Monthly',
    definition: 'How much the consumer price index changed from the same month a year earlier.',
    breaks: [0, 2, 5, 10], source: 'BIS consumer prices', url: 'https://data.bis.org/topics/CPI',
  },
  growth: {
    label: 'GDP growth', measure: 'Real GDP growth', unit: 'Annual change', cadence: 'Annual',
    definition: 'How much economic output grew or shrank over the year, after adjusting for price changes.',
    breaks: [0, 2, 4, 6], source: 'World Bank national accounts', url: 'https://data.worldbank.org/indicator/NY.GDP.MKTP.KD.ZG',
  },
  jobs: {
    label: 'Unemployment', measure: 'Unemployment rate', unit: 'Share of the labor force', cadence: 'Annual',
    definition: 'The share of the labor force without work and seeking employment, using modeled ILO estimates.',
    breaks: [3, 5, 8, 12], source: 'World Bank · ILO estimates', url: 'https://data.worldbank.org/indicator/SL.UEM.TOTL.ZS',
  },
  rates: {
    label: 'Policy rate', measure: 'Central bank policy rate', unit: 'Annual interest rate', cadence: 'Monthly',
    definition: 'The policy rate reported for the end of the month. Euro-area members share the ECB rate.',
    breaks: [0, 2, 5, 10], source: 'BIS policy rates', url: 'https://data.bis.org/topics/CBPOL',
  },
};
export type Key = keyof typeof indicators;
export const keys = Object.keys(indicators) as Key[];
export const formatValue = (n: number) => new Intl.NumberFormat('en-GB', {maximumFractionDigits: 2}).format(n);
export const periodLabel = (p: string) => p.length === 4 ? p :
  new Intl.DateTimeFormat('en-GB', {month:'short', year:'numeric',timeZone:'UTC'}).format(new Date(p+'-01T00:00:00Z'));
export function priorPeriod(p: string) {
  if (p.length === 4) return String(Number(p)-1);
  const year = Number(p.slice(0,4)), month = Number(p.slice(5));
  return month === 1 ? (year-1)+'-12' : year+'-'+String(month-1).padStart(2,'0');
}
export function periodsFor(release: Release) {
  const coverage = new Map<string, number>();
  const series = Object.values(release.series);
  for (const row of series) for (const p of Object.keys(row)) coverage.set(p, (coverage.get(p) ?? 0) + 1);
  const periods = Array.from(coverage.keys()).sort().reverse();
  const latest = periods.find(p => coverage.get(p)! >= series.length * .6) ?? periods[0];
  return { periods, latest };
}
