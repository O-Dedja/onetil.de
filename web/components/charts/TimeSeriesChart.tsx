import { scaleLinear, scaleTime } from "d3-scale";
import { line as d3line, area as d3area, curveMonotoneX } from "d3-shape";
import type { ForecastPoint, ObservationPoint } from "@/lib/types";
import styles from "./TimeSeriesChart.module.css";

interface TimeSeriesChartProps {
  observations: ObservationPoint[];
  forecast?: ForecastPoint[];
  unit: string;
  seriesLabel: string;
  caption?: string;
  /** Smaller, axis-free rendering for grid cards (the homepage). */
  compact?: boolean;
}

const WIDTH = 960;
const HEIGHT = 420;
const MARGIN = { top: 28, right: 28, bottom: 36, left: 56 };
const COMPACT_HEIGHT = 220;
const COMPACT_MARGIN = { top: 12, right: 12, bottom: 12, left: 12 };

/**
 * Renders observed history as a solid line and any forecast as a
 * dashed line inside a shaded quantile band — line style carries the
 * distinction, not color alone, so the honesty survives grayscale
 * printing and color-blind readers alike. Computed entirely on the
 * server: this component ships zero client-side JavaScript.
 */
export function TimeSeriesChart({
  observations,
  forecast = [],
  unit,
  seriesLabel,
  caption,
  compact = false,
}: TimeSeriesChartProps) {
  if (observations.length === 0) {
    return <p className={styles.empty}>No observations yet for {seriesLabel}.</p>;
  }

  const height = compact ? COMPACT_HEIGHT : HEIGHT;
  const margin = compact ? COMPACT_MARGIN : MARGIN;

  const obsDates = observations.map((d) => new Date(d.date));
  const fDates = forecast.map((d) => new Date(d.date));
  const allDates = [...obsDates, ...fDates];

  const allValues = [
    ...observations.map((d) => d.value),
    ...forecast.flatMap((d) => [d.lower, d.upper, d.median]),
  ];
  const valueExtent = [Math.min(...allValues), Math.max(...allValues)];
  const pad = (valueExtent[1] - valueExtent[0]) * 0.12 || 1;

  const x = scaleTime()
    .domain([allDates[0], allDates[allDates.length - 1]])
    .range([margin.left, WIDTH - margin.right]);

  const y = scaleLinear()
    .domain([valueExtent[0] - pad, valueExtent[1] + pad])
    .range([height - margin.bottom, margin.top]);

  const observedLine = d3line<ObservationPoint>()
    .x((d) => x(new Date(d.date)))
    .y((d) => y(d.value))
    .curve(curveMonotoneX)(observations);

  // The forecast line continues from the final observation so the
  // dashed segment reads as a continuation, not a disconnected series.
  const bridgePoint: ForecastPoint | null = observations.length
    ? {
        date: observations[observations.length - 1].date,
        median: observations[observations.length - 1].value,
        lower: observations[observations.length - 1].value,
        upper: observations[observations.length - 1].value,
      }
    : null;
  const forecastSeries = bridgePoint ? [bridgePoint, ...forecast] : forecast;

  const forecastLine = forecast.length
    ? d3line<ForecastPoint>()
        .x((d) => x(new Date(d.date)))
        .y((d) => y(d.median))
        .curve(curveMonotoneX)(forecastSeries)
    : null;

  const forecastBand = forecast.length
    ? d3area<ForecastPoint>()
        .x((d) => x(new Date(d.date)))
        .y0((d) => y(d.lower))
        .y1((d) => y(d.upper))
        .curve(curveMonotoneX)(forecastSeries)
    : null;

  const yTicks = compact ? [] : y.ticks(4);
  const xTicks = compact ? [] : x.ticks(Math.min(6, allDates.length));
  const originX = x(obsDates[obsDates.length - 1]);
  const hasForecast = forecast.length > 0;

  const dateFmt = new Intl.DateTimeFormat("en", { month: "short", year: "2-digit" });
  const numFmt = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });

  return (
    <figure className={styles.figure}>
      <svg
        viewBox={`0 0 ${WIDTH} ${height}`}
        role="img"
        aria-labelledby="chart-title chart-desc"
        className={styles.svg}
      >
        <title id="chart-title">{seriesLabel}</title>
        <desc id="chart-desc">
          {observations.length} observed values in {unit}
          {hasForecast
            ? `, followed by a ${forecast.length}-step forecast with an honest uncertainty interval.`
            : "."}
        </desc>

        {/* gridlines + y labels */}
        {yTicks.map((t) => (
          <g key={t}>
            <line
              x1={margin.left}
              x2={WIDTH - margin.right}
              y1={y(t)}
              y2={y(t)}
              className={styles.gridline}
            />
            <text x={margin.left - 10} y={y(t)} className={styles.axisLabel} textAnchor="end" dominantBaseline="middle">
              {numFmt.format(t)}
            </text>
          </g>
        ))}

        {/* x ticks */}
        {xTicks.map((t, i) => (
          <text
            key={i}
            x={x(t)}
            y={height - margin.bottom + 20}
            className={styles.axisLabel}
            textAnchor="middle"
          >
            {dateFmt.format(t)}
          </text>
        ))}

        {/* forecast origin */}
        {hasForecast && (
          <>
            <line
              x1={originX}
              x2={originX}
              y1={margin.top}
              y2={height - margin.bottom}
              className={styles.originLine}
            />
            {!compact && (
              <text x={originX + 6} y={margin.top + 12} className={styles.originLabel}>
                forecast →
              </text>
            )}
          </>
        )}

        {forecastBand && <path d={forecastBand} className={styles.band} />}
        {forecastLine && <path d={forecastLine} className={styles.forecastLine} />}
        <path d={observedLine ?? undefined} className={styles.observedLine} />

        {!compact && (
          <line
            x1={margin.left}
            x2={WIDTH - margin.right}
            y1={height - margin.bottom}
            y2={height - margin.bottom}
            className={styles.axisLine}
          />
        )}
      </svg>

      {caption && <figcaption className={styles.caption}>{caption}</figcaption>}

      {/* Non-visual equivalent for screen readers and text browsers. */}
      <table className="visually-hidden">
        <caption>
          {seriesLabel} ({unit})
        </caption>
        <thead>
          <tr>
            <th scope="col">Date</th>
            <th scope="col">Observed</th>
            <th scope="col">Forecast median</th>
            <th scope="col">Forecast lower</th>
            <th scope="col">Forecast upper</th>
          </tr>
        </thead>
        <tbody>
          {observations.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td>{d.value}</td>
              <td />
              <td />
              <td />
            </tr>
          ))}
          {forecast.map((d) => (
            <tr key={d.date}>
              <td>{d.date}</td>
              <td />
              <td>{d.median}</td>
              <td>{d.lower}</td>
              <td>{d.upper}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
