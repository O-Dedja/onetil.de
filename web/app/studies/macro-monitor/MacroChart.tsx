"use client";

import { useState } from "react";
import { macroDate, macroValue, type MacroSeries, type Point } from "@/lib/macro-monitor";
import styles from "./page.module.css";

const PLOT = { left: 51, right: 548, top: 14, bottom: 173, width: 568, height: 207 };
const DAY = 86_400_000;

export function MacroChart({ series, history }: { series: MacroSeries; history: Point[] }) {
  const daily = series.frequency === "daily";
  const ranges = daily ? [["3M", 92], ["1Y", 366], ["All", Infinity]] as const
    : [["1Y", 366], ["3Y", 1096], ["All", Infinity]] as const;
  const [range, setRange] = useState(0);
  const [cursor, setCursor] = useState<string | null>(null);
  const end = Date.parse(history.at(-1)![0]);
  const points = history.filter(([date]) => end - Date.parse(date) <= ranges[range][1] * DAY);
  const cursorIndex = points.findIndex(([date]) => date === cursor);
  const selected = cursorIndex < 0 ? points.length - 1 : cursorIndex;
  const times = points.map(([date]) => Date.parse(date));
  const min = Math.min(...points.map(([, value]) => value));
  const max = Math.max(...points.map(([, value]) => value));
  const span = max - min || Math.max(.01, Math.abs(max) * .03);
  const lower = min - span * .12;
  const upper = max + span * .12;
  const x = (i: number) => PLOT.left + (PLOT.right - PLOT.left) * (times[i] - times[0]) / (end - times[0] || 1);
  const y = (value: number) => PLOT.bottom - (PLOT.bottom - PLOT.top) * (value - lower) / (upper - lower);
  const gap = { daily: 9, weekly: 8, monthly: 34, quarterly: 94 }[series.frequency] * DAY;
  const line = points.map(([, value], i) =>
    `${i && times[i] - times[i - 1] <= gap ? "L" : "M"}${x(i).toFixed(2)},${y(value).toFixed(2)}`).join(" ");
  const marker = points[selected];
  const ticks = [...new Set([0, Math.floor((points.length - 1) / 2), points.length - 1])];
  function inspect(event: React.PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - rect.left) * PLOT.width / rect.width;
    const index = times.reduce((nearest, _, i) => Math.abs(x(i) - position) < Math.abs(x(nearest) - position) ? i : nearest, 0);
    setCursor(points[index][0]);
  }

  return (
    <figure className={styles.chart}>
      <div className={styles.chartTools}>
        <figcaption><time dateTime={marker[0]}>{macroDate(marker[0], series.frequency)}</time>
          <strong>{macroValue(marker[1], series.precision)}</strong><span>{series.unit}</span></figcaption>
        <div className={styles.ranges} role="group" aria-label="Chart time range">
          {ranges.map(([label], i) => <button key={label} type="button" aria-pressed={i === range}
            onClick={() => { setRange(i); setCursor(null); }}>{label}</button>)}
        </div>
      </div>
      <svg className={styles.plot} viewBox={`0 0 ${PLOT.width} ${PLOT.height}`} role="img" tabIndex={0}
        aria-label={`${series.name} history, ${macroDate(points[0][0], series.frequency)} to ${macroDate(points.at(-1)![0], series.frequency)}. Use arrow keys to inspect readings.`}
        onPointerDown={inspect}
        onPointerMove={event => { if (event.pointerType !== "touch") inspect(event); }}
        onKeyDown={event => {
          const indices: Record<string, number> = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: points.length - 1 };
          const index = indices[event.key];
          if (index === undefined) return;
          event.preventDefault();
          setCursor(points[Math.max(0, Math.min(index, points.length - 1))][0]);
        }}>
        {[lower, (lower + upper) / 2, upper].map(value => <g key={value}>
          <line x1={PLOT.left} x2={PLOT.right} y1={y(value)} y2={y(value)} className={styles.grid} />
          <text x={PLOT.left - 6} y={y(value)} textAnchor="end" dominantBaseline="middle">
            {new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: Math.max(2, series.precision) }).format(value)}
          </text>
        </g>)}
        {ticks.map((i, index) => <text key={i} x={x(i)} y={PLOT.height - 6}
          textAnchor={index === 0 ? "start" : index === ticks.length - 1 ? "end" : "middle"}>
          {macroDate(points[i][0], series.frequency)}
        </text>)}
        <path d={line} className={styles.trace} />
        <line x1={x(selected)} x2={x(selected)} y1={PLOT.top} y2={PLOT.bottom} className={styles.cursor} />
        <circle cx={x(selected)} cy={y(marker[1])} r={4} className={styles.marker} />
      </svg>
      <p className="visually-hidden" role="status">{macroDate(marker[0], series.frequency)}, {macroValue(marker[1], series.precision)} {series.unit}</p>
    </figure>
  );
}
