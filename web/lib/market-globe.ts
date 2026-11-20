export type Close = {date: string; value: number};
export type Headline = {title: string; publisher: string; date: string; url: string};
export type Market = {
  id: string; name: string; benchmark: string; zone: string; source: string;
  history: Close[]; retrieved: string | null; status: string; news: Headline[];
};
export type MarketSnapshot = {checked: string; markets: Market[]};
export type Direction = 'up' | 'down' | 'flat' | 'unavailable';

export const exchangeLocations: Record<string, [number, number]> = {
  '840': [-74.01,40.71], '124': [-79.38,43.65], '076': [-46.63,-23.55],
  '484': [-99.17,19.43], '826': [-0.09,51.51], '276': [8.68,50.12],
  '250': [2.34,48.87], '710': [28.06,-26.10], '356': [72.83,18.93],
  '156': [121.51,31.24], '392': [139.78,35.68], '410': [126.93,37.52],
  '036': [151.21,-33.87],
};
export function movement(m: Market) {
  const n = m.history.length;
  if (n < 2) return null;
  const latest = m.history[n - 1], previous = m.history[n - 2];
  return { latest, previous, percent: 100 * (latest.value - previous.value) / previous.value };
}
export function isOld(m: Market, clock: string) {
  const last = m.history.at(-1);
  if (!last) return true;
  const localDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: m.zone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(clock));
  return Date.parse(localDay) - Date.parse(last.date) > 4 * 86400000;
}
export function direction(m: Market, clock: string): Direction {
  const move = movement(m);
  const checked = Date.parse(m.retrieved ?? '');
  if (!move || m.status !== 'ok' || !Number.isFinite(checked) || isOld(m, clock) ||
      Date.parse(clock) - checked > 48 * 3600000) return 'unavailable';
  if (move.percent === 0) return 'flat';
  return move.percent > 0 ? 'up' : 'down';
}
export function percent(value: number) {
  if (value !== 0 && Math.abs(value) < .005) return value > 0 ? '+<0.01%' : '−<0.01%';
  return (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value).toFixed(2) + '%';
}
export const indexPoints = new Intl.NumberFormat('en-GB', {minimumFractionDigits: 2, maximumFractionDigits: 2});
export const prettyDate = (date: string) => new Intl.DateTimeFormat('en-GB', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC',
}).format(new Date(date));
