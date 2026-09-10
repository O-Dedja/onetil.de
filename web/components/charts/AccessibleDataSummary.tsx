import type { ForecastPoint, ObservationPoint } from "@/lib/types";

interface AccessibleDataSummaryProps {
  observations: ObservationPoint[];
  forecast?: ForecastPoint[];
  unit: string;
  seriesLabel: string;
}

export function AccessibleDataSummary({
  observations,
  forecast = [],
  unit,
  seriesLabel,
}: AccessibleDataSummaryProps) {
  if (observations.length === 0) return null;

  const firstObs = observations[0];
  const lastObs = observations[observations.length - 1];
  const values = observations.map((o) => o.value);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);

  // Take the 10 most recent observations for preview
  const recentObservations = observations.slice(-10);

  return (
    <div className="visually-hidden" aria-live="polite">
      <h3>
        Accessible Data Summary for {seriesLabel} ({unit})
      </h3>
      <p>
        Series contains {observations.length.toLocaleString()} total historical
        observations spanning from {firstObs.date} to {lastObs.date}. Minimum
        recorded value: {minVal.toFixed(2)} {unit}; maximum recorded value:{" "}
        {maxVal.toFixed(2)} {unit}. Most recent observation: {lastObs.value.toFixed(2)}{" "}
        {unit} on {lastObs.date}.
        {forecast.length > 0
          ? ` Followed by a ${forecast.length}-step forecast ending on ${
              forecast[forecast.length - 1].date
            }.`
          : " No forecast currently active."}
      </p>

      <table>
        <caption>
          Recent observations (last 10 of {observations.length.toLocaleString()})
          and forecast for {seriesLabel}
        </caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Observed ({unit})</th>
            <th scope="col">Forecast Median</th>
            <th scope="col">Forecast 80% CI Lower</th>
            <th scope="col">Forecast 80% CI Upper</th>
          </tr>
        </thead>
        <tbody>
          {recentObservations.map((d) => (
            <tr key={`obs-${d.date}`}>
              <td>{d.date}</td>
              <td>{d.value}</td>
              <td>—</td>
              <td>—</td>
              <td>—</td>
            </tr>
          ))}
          {forecast.map((d) => (
            <tr key={`fc-${d.date}`}>
              <td>{d.date}</td>
              <td>—</td>
              <td>{d.median}</td>
              <td>{d.lower}</td>
              <td>{d.upper}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
