"use client";

import { useEffect, useState } from "react";
import { ARAL_ASSETS, BASINS, BASIN_LABELS, aralDate, aralDateRange, type AralFrame, type AralSurvey } from "@/lib/aral-sea";
import styles from "./page.module.css";

const AREA = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
const CHART = { width: 440, height: 215, left: 55, right: 18, top: 16, bottom: 28 };
const PLACES = [
  { name: "North Aral", x: 70, y: 14 },
  { name: "West basin", x: 15, y: 51 },
  { name: "East basin", x: 66, y: 62 },
];

function AreaChart({ frames, index, onSelect }: {
  frames: AralFrame[]; index: number; onSelect: (index: number) => void;
}) {
  const { width, height, left, right, top, bottom } = CHART;
  const earliest = frames[0].year, latest = frames.at(-1)!.year;
  const max = Math.ceil(Math.max(...frames.flatMap(frame => Object.values(frame.area))) / 10000) * 10000;
  const x = (year: number) => left + (width - left - right) * (year - earliest) / (latest - earliest || 1);
  const y = (area: number) => top + (height - top - bottom) * (1 - area / (max || 1));
  const current = frames[index];
  const ticks = [earliest, ...[1990, 2000, 2010, 2020].filter(t => t - earliest >= 5 && latest - t >= 5), latest];
  const levels = Array.from({ length: 5 }, (_, i) => i * max / 4);
  return <figure className={styles.chart} aria-labelledby="aral-chart-title">
    <div className={styles.chartHeading}>
      <h2 id="aral-chart-title">Water area</h2><span>km²</span>
    </div>
    <svg viewBox={`0 0 ${width} ${height}`} role="img"
      aria-label={`Three basin series from ${earliest} to ${latest}. Highlighting ${current.year}. Use the time slider to select other observations.`}
      onClick={e => {
        const rect = e.currentTarget.getBoundingClientRect();
        const position = (e.clientX - rect.left) * width / rect.width;
        const closest = frames.reduce((best, frame, i) =>
          Math.abs(position - x(frame.year)) < Math.abs(position - x(frames[best].year)) ? i : best, 0);
        onSelect(closest);
      }}>
      {levels.map(level => <g key={level}>
        <line className={styles.gridline} x1={left} x2={width - right} y1={y(level)} y2={y(level)} />
        <text x={left - 9} y={y(level)} textAnchor="end" dominantBaseline="middle">{AREA.format(level)}</text>
      </g>)}
      {ticks.map(year => <text key={year} x={x(year)} y={height - 7} textAnchor="middle">{year}</text>)}
      <line className={styles.cursor} x1={x(current.year)} x2={x(current.year)} y1={top} y2={height - bottom} />
      {BASINS.map(basin => <g key={basin} className={styles.series} data-basin={basin}>
        <polyline points={frames.map(f => `${x(f.year)},${y(f.area[basin])}`).join(" ")} />
        {frames.map((f, i) => <circle key={f.year} cx={x(f.year)} cy={y(f.area[basin])} r={i === index ? 5 : 2.5}
          data-active={i === index || undefined}>
          <title>{`${f.year} · ${BASIN_LABELS[basin]} · ${AREA.format(f.area[basin])} km²`}</title>
        </circle>)}
      </g>)}
    </svg>
    <figcaption>Each dot is a saved late-summer observation.</figcaption>
  </figure>;
}

export function AralExplorer({ frames, width, height, resolution, surveys }: {
  frames: AralFrame[]; width: number; height: number; resolution: number; surveys: AralSurvey[];
}) {
  const [index, setIndex] = useState(frames.length - 1);
  const [reference, setReference] = useState(false);
  const [survey, setSurvey] = useState(false);
  const [sample, setSample] = useState(0);
  const current = frames[index], first = frames[0];
  const point = surveys[sample];
  const total = BASINS.reduce((sum, basin) => sum + current.area[basin], 0);
  const original = BASINS.reduce((sum, basin) => sum + first.area[basin], 0);
  const remaining = Math.round(100 * total / original);
  const checkpoints = [
    { year: first.year, label: "Earliest image" },
    { year: 2006, label: "First image after completion of the Kok-Aral Dam" },
    { year: 2014, label: "Eastern basin dries" },
    { year: 2017, label: "Water returns to part of the eastern basin" },
    { year: frames.at(-1)!.year, label: "Latest image" },
  ].filter(({ year }, i, list) => frames.some(frame => frame.year === year) && list.findIndex(item => item.year === year) === i);

  useEffect(() => {
    for (const neighbor of [frames[index - 1], frames[index + 1]]) {
      if (!neighbor) continue;
      const image = new window.Image();
      image.src = `${ARAL_ASSETS}/${neighbor.year}.webp`;
    }
  }, [frames, index]);

  return <section className={styles.explorer} aria-label="Interactive Aral Sea observations">
    <div className={styles.visual}>
      <figure className={styles.map}>
        <div className={styles.imageStage} style={{ aspectRatio: `${width} / ${height}` }}>
          {/* Saved imagery already has display resolution and WebP compression. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img key={current.year} className={styles.image} src={`${ARAL_ASSETS}/${current.year}.webp`} width={width} height={height}
            fetchPriority="high" alt={`Aral Sea satellite mosaic, ${aralDateRange(current.first, current.last)}`} />
          {reference && (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.overlay} src={`${ARAL_ASSETS}/${first.year}-water.webp`} width={width} height={height} alt="" />
          )}
          {!survey && PLACES.map(place => <span key={place.name} className={styles.place}
            style={{ left: `${place.x}%`, top: `${place.y}%` }} aria-hidden="true">{place.name}</span>)}
          {survey && surveys.map((s, i) => <button type="button" key={s.sample}
            className={styles.surveyPin} style={{ left: `${s.x}%`, top: `${s.y}%` }}
            aria-label={`1980 survey point ${i + 1}, ${s.depth} metres`}
            aria-pressed={sample === i} onClick={() => setSample(i)}>{i + 1}</button>)}
          <span className={styles.mapDate}>{current.year}</span>
          <span className={styles.scale} aria-label="Scale bar 50 kilometres"
            style={{ width: `calc(${100 * 50000 / (width * resolution)}% + .9rem)` }}>
            <i />50 km
          </span>
        </div>
        <figcaption><span>{aralDateRange(current.first, current.last)} · Landsat</span>
          <span>North ↑ <span aria-hidden="true">·</span> Same scale throughout</span></figcaption>
      </figure>
      <div className={styles.transport}>
        <button type="button" onClick={() => setIndex(index - 1)} disabled={index === 0} aria-label="Previous image">←</button>
        <label className={styles.slider}>
          <span>Image year</span>
          <input type="range" min={0} max={frames.length - 1} value={index} aria-valuetext={String(current.year)}
            onChange={e => setIndex(Number(e.currentTarget.value))} />
        </label>
        <button type="button" onClick={() => setIndex(index + 1)} disabled={index === frames.length - 1} aria-label="Next image">→</button>
      </div>
      <div className={styles.checkpoints} aria-label="Jump to an image">
        {checkpoints.map(({ year, label }) => <button type="button" key={year} aria-current={year === current.year ? "date" : undefined}
          title={label} onClick={() => setIndex(frames.findIndex(frame => frame.year === year))}>{year}</button>)}
      </div>
    </div>
    <div className={styles.readout}>
      <p className={styles.eyeline}>Selected image · {current.year}</p>
      <div className={styles.total}><strong>{AREA.format(total)}</strong><span>km² of water</span></div>
      <p className={styles.relative}>{remaining}% of the area in the {first.year} image</p>
      <dl className={styles.basins}>
        {BASINS.map(basin => <div data-basin={basin} key={basin}>
          <dt><i aria-hidden="true" />{BASIN_LABELS[basin]}</dt><dd>{AREA.format(current.area[basin])} <span>km²</span></dd>
        </div>)}
      </dl>
      <AreaChart frames={frames} index={index} onSelect={setIndex} />
      <div className={styles.layers}>
        <label><input type="checkbox" checked={reference} onChange={e => setReference(e.currentTarget.checked)} />
          Show {first.year} shoreline</label>
        {surveys.length > 0 && <label><input type="checkbox" checked={survey} onChange={e => setSurvey(e.currentTarget.checked)} />
          Show 1980 depth survey</label>}
      </div>
      {survey && point && <div className={styles.surveyReadout} aria-live="polite">
        <div><strong>{point.depth.toLocaleString("en")} m</strong><span>Depth measured on {aralDate(point.date)}</span></div>
        <label>Survey point <select value={sample} onChange={e => setSample(Number(e.currentTarget.value))}>
          {surveys.map((s, i) => <option key={s.sample} value={i}>{i + 1} · {s.latitude.toFixed(2)}° N, {s.longitude.toFixed(2)}° E</option>)}
        </select></label>
        <p>These soundings show how deep the sea was at the marked points in 1980. The photograph keeps its own date.</p>
      </div>}
    </div>
  </section>;
}
