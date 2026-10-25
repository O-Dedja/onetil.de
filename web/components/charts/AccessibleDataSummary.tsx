import type { ForecastPoint, ObservationPoint } from "@/lib/types";
import styles from "./TimeSeriesChart.module.css";

interface AccessibleDataSummaryProps {
  observations: ObservationPoint[];
  forecast?: ForecastPoint[];
  unit: string;
  seriesLabel: string;
  intervalLabel?: string;
}

export function AccessibleDataSummary({ observations, forecast = [], unit, seriesLabel, intervalLabel = "Prediction interval" }: AccessibleDataSummaryProps) {
  if (!observations.length) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const point of observations) { min = Math.min(min, point.value); max = Math.max(max, point.value); }
  const first = observations[0];
  const last = observations[observations.length - 1];
  const format = (value: number) => value.toLocaleString("en", { maximumFractionDigits: 3 });
  return (
    <details className={styles.dataDetails}>
      <summary>Read the data as a table</summary>
      <p className={styles.summary}>
        {seriesLabel}: {observations.length.toLocaleString("en")} observations from {first.date} to {last.date}.
        Recorded range: {format(min)} to {format(max)} {unit}.
        The latest observation is {format(last.value)} {unit}.
        {forecast.length ? ` The published forecast has ${forecast.length} steps, ending ${forecast[forecast.length - 1].date}.` : " No forecast is published."}
        {" "}CSV includes the full series.
      </p>
      <div className={styles.tableScroll} role="region" aria-label={`${seriesLabel} data table`} tabIndex={0}>
        <table className={styles.table}>
          <caption>Last 10 observations and all published forecasts. Bounds: {intervalLabel.toLowerCase()}.</caption>
          <thead><tr><th scope="col">Date</th><th scope="col">Type</th><th scope="col">Value ({unit})</th><th scope="col">Lower</th><th scope="col">Upper</th></tr></thead>
          <tbody>
            {observations.slice(-10).map(point => <tr key={`obs-${point.date}`}><th scope="row">{point.date}</th><td>Observed</td><td>{format(point.value)}</td><td>—</td><td>—</td></tr>)}
            {forecast.map(point => <tr key={`fc-${point.date}`}><th scope="row">{point.date}</th><td>Forecast median</td><td>{format(point.median)}</td><td>{format(point.lower)}</td><td>{format(point.upper)}</td></tr>)}
          </tbody>
        </table>
      </div>
    </details>
  );
}
