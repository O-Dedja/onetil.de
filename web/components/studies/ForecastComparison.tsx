"use client";

import { ConceptTerm } from "@/components/ui/ConceptGuide";
import { useEffect, useState } from "react";
import { ForecastPlot } from "./ForecastPlot";
import {forecastDate,comparisonDate} from "@/lib/comparison-time";
import { LAB_MODELS, hasLabModels } from "@/lib/lab-models";
import styles from "./ForecastComparison.module.css";

type Point = { date: string; value: number };
type Scores = { mae: number; mase: number | null; pinball: number; coverage: number; width: number };
type Entry = { origin: string; inputHash: string; quantiles: number[][]; scores: Scores | null };
export type Comparison = {
  seriesId?: string; title?: string; artifactUrl?: string;
  frequency?: "hourly" | "daily" | "monthly"; seasonLength?: number;
  status: string; generatedAt: string | null; horizon: number; contextLimit: number;
  observations: Point[]; source: { source: string; sourceUrl: string; retrievedAt: string|null; units: string; maxPublicationLagHours?:number };
  checkpoints: { origin: string; inputHash: string; contextCount: number; actual: Point[] }[];
  models: { id: string; model: string; revision: string; packageVersion: string; kind?: "pretrained" | "fitted"; sourceUrl?: string; entries: Entry[] }[];
};
const CATALOG = LAB_MODELS;
const fmt = (n: number | null) => n === null ? "—" : n.toFixed(2);


export function ForecastComparison({ data: initialData, artifactUrl="/studies/forecast-comparison.json" }: { data: Comparison; artifactUrl?: string }) {
  const [data, setData] = useState(initialData);
  const [selectedOrigin, setSelectedOrigin] = useState<string | null>(null);
  const index = selectedOrigin === null ? Math.max(0,data.checkpoints.length-1) : Math.max(0,data.checkpoints.findIndex(c=>c.origin === selectedOrigin));
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const refresh = async () => {
      setNow(Date.now());
      if (document.hidden) return;
      try {
        const response = await fetch(`${artifactUrl}?t=${Date.now()}`, {cache:"no-store",signal:AbortSignal.timeout(15000)});
        if (!response.ok) return;
        const next: Comparison = await response.json();
        if ((initialData.seriesId && next.seriesId !== initialData.seriesId) || next.status !== "ready" || !hasLabModels(next.models) || !next.observations?.length || !next.checkpoints?.length) return;
        setData(previous => {
          if (next.generatedAt === previous.generatedAt) return previous;
          return next;
        });
      } catch { /* Keep the last complete forecast visible on temporary network failure. */ }
    };
    const initialTimer = setTimeout(() => setNow(Date.now()), 0);
    const timer = setInterval(() => void refresh(), 5*60*1000);
    document.addEventListener("visibilitychange",refresh);
    return () => { clearTimeout(initialTimer); clearInterval(timer); document.removeEventListener("visibilitychange",refresh); };
  }, [artifactUrl, initialData.seriesId]);
  const frequency=data.frequency??"daily";
  const hourly=frequency==="hourly";
  const daily = frequency === "daily";
  const period = hourly?"hours":daily ? "days" : "months";
  const unitPeriod=hourly?"hour":daily?"day":"month";
  const units = data.source.units || (daily ? "GWh" : "TWh");
  const seriesName = data.title ?? "German electricity demand";
  const label = (date: string) => comparisonDate(date,frequency);
  const lastObservation = data.observations.at(-1)!.date;
  const stale = now !== null && (hourly?(now-Date.parse(lastObservation))/3600000>(data.source.maxPublicationLagHours??6)+1:daily&&(now-Date.parse(lastObservation+"T00:00:00Z"))/86400000>3);
  const refreshLimit=hourly?2:12;
  const refreshLate = now !== null && (hourly||daily) && (now-Date.parse(data.source.retrievedAt??""))/3600000 > refreshLimit;
  const [visible, setVisible] = useState(CATALOG.map(m => m.id));
  const [scope, setScope] = useState("all");
  const checkpoint = data.checkpoints[index];
  const ready = data.status === "ready" && !!checkpoint && hasLabModels(data.models);
  const origin = checkpoint?.origin ?? data.observations.at(-1)!.date;
  const actual = checkpoint?.actual ?? [];
  const forecasts = CATALOG.map(model => ({ ...model,
    entry: data.models.find(m => m.id === model.id)?.entries.find(e => e.origin === origin) }));
  const forecastDates = Array.from({length:data.horizon}, (_,i)=>forecastDate(origin,i+1,frequency));
  const chartObservations = data.observations.filter(p=>p.date<=forecastDates.at(-1)!);
  const complete = data.checkpoints.filter(c => c.actual.length === data.horizon && data.models.every(m => m.entries.some(e => e.origin === c.origin && e.inputHash === c.inputHash && e.scores)));
  const scores = (id: string): Scores | null => {
    const model = data.models.find(m => m.id === id);
    const rows = scope === "checkpoint" ? model?.entries.filter(e => e.origin === origin && e.inputHash === checkpoint?.inputHash && e.scores) : model?.entries.filter(e => complete.some(c => c.origin === e.origin) && e.scores);
    if (!rows?.length) return null;
    const mean = (key: keyof Scores) => rows.reduce((n, e) => n + (e.scores![key] ?? 0), 0)/rows.length;
    return { mae: mean("mae"), mase: rows.some(e => e.scores!.mase === null) ? null : mean("mase"), pinball: mean("pinball"), coverage: mean("coverage"), width: mean("width") };
  };
  return <section className={styles.explorer} aria-labelledby="comparison-title">
    <div className={styles.heading}><div><h2 id="comparison-title">Four models. {hourly?"Two days ahead.":daily ? "Four weeks ahead." : "One unknown year."}</h2></div><span className={styles.badge}>{ready ? <>3 <ConceptTerm id="pretrained-model">pretrained</ConceptTerm> + fitted <ConceptTerm id="autoarima"/></> : "Computation pending"}</span></div>
    <div className={styles.freshness} aria-label="Data freshness"><span><strong>Last observation</strong> {label(lastObservation)}</span><span><strong>Source retrieved</strong> {data.source.retrievedAt?.replace("T"," ").slice(0,16)??"Pending"} UTC</span><span><strong>Forecast computed</strong> {data.generatedAt?.replace("T"," ").slice(0,16) ?? "Pending"} UTC</span><span>{hourly?"Refreshes every hour":daily ? "Refreshes every 6 hours" : "Monthly source archive"}</span></div>
    {stale && <p role="status" className={styles.pending}>Source delayed: the last observation is outside the expected publication window. The previous forecast is retained with its original cutoff.</p>}
    {refreshLate && <p role="status" className={styles.pending}>Refresh overdue: no successful source update in over {refreshLimit} hours. Values below are the last successful publication.</p>}
    <p className={styles.caption}>Same {data.contextLimit} {period} of history · <ConceptTerm id="forecast-horizon">{data.horizon}-{unitPeriod} horizon</ConceptTerm> · <ConceptTerm id="median">medians</ConceptTerm> and <ConceptTerm id="prediction-interval">central 80% prediction intervals</ConceptTerm></p>
    {!ready && <p role="status" className={styles.pending}>No complete four-model comparison has been published yet. The chart shows recorded observations only. GitHub Actions must successfully run all four models before forecast curves and scores appear.</p>}
    <div className={styles.controls}><label>Forecast origin<select aria-label="Forecast origin" value={index} onChange={e => setSelectedOrigin(Number(e.target.value) === data.checkpoints.length-1 ? null : data.checkpoints[Number(e.target.value)].origin)} disabled={!ready}>
      {data.checkpoints.length ? data.checkpoints.map((c,i) => <option key={c.origin} value={i}>{label(c.origin)} · {c.actual.length === data.horizon ? "held out" : "live forecast"}</option>) : <option value={0}>Awaiting computation</option>}
    </select></label><p>{ready ? `${checkpoint.contextCount} training ${period} · ${actual.length} later observations` : "Observation archive loaded"}<br/>Units: {units} · {seriesName}</p></div>
    <fieldset className={styles.legend}><legend>Show forecasts and intervals <span>· Select a dotted term for its map</span></legend>{forecasts.map(m => <div className={styles.modelControl} key={m.id} style={{ borderColor: m.color }}>
      <input type="checkbox" aria-label={`Show ${m.name}`} checked={visible.includes(m.id)} onChange={() => setVisible(v => v.includes(m.id) ? v.filter(k => k !== m.id) : [...v,m.id])}/>
      <strong><ConceptTerm id={m.id}>{m.name}</ConceptTerm></strong>
      <small>{m.entry ? m.detail : "Awaiting genuine model output"}</small>
    </div>)}</fieldset>
    <ForecastPlot label={seriesName} observations={chartObservations} origin={origin} dates={forecastDates} units={units} frequency={frequency}
      forecasts={forecasts.filter(m=>visible.includes(m.id) && m.entry).map(m=>({...m,quantiles:m.entry!.quantiles}))}/>
    <div className={styles.scoreHeading}><h3>Accuracy &amp; uncertainty</h3><label>Score window <select value={scope} onChange={e => setScope(e.target.value)}><option value="checkpoint">Selected checkpoint</option><option value="all">All matched historical checkpoints ({complete.length})</option></select></label></div>
    <div className={styles.scroll}><table><caption>{scope === "all" ? `Equal-weight average over ${complete.length} common, complete ${data.horizon}-${unitPeriod} windows` : `Next ${data.horizon} ${period} after ${label(origin)}; live origins are unscored`}</caption><thead><tr><th scope="col">Model</th><th scope="col"><ConceptTerm id="mae">MAE</ConceptTerm> ↓</th><th scope="col"><ConceptTerm id="mase">MASE</ConceptTerm> ↓</th><th scope="col"><ConceptTerm id="pinball">Mean pinball</ConceptTerm> ↓</th><th scope="col"><ConceptTerm id="coverage">80% coverage</ConceptTerm></th><th scope="col"><ConceptTerm id="interval-width">Mean width</ConceptTerm></th></tr></thead><tbody>{forecasts.map(m=>{const s=scores(m.id);return <tr key={m.id}><th scope="row">{m.name}</th><td>{s ? fmt(s.mae) : "—"}</td><td>{s ? fmt(s.mase) : "—"}</td><td>{s ? fmt(s.pinball) : "—"}</td><td>{s ? `${(s.coverage*100).toFixed(1)}%` : "—"}</td><td>{s ? fmt(s.width) : "—"}</td></tr>;})}</tbody></table></div>
    <p className={styles.caption}>MAE, pinball and width are in {units}. MASE uses only training data: mean absolute {hourly?`lag-${data.seasonLength??24} hourly`:data.seasonLength === 1 ? "day-on-day" : daily ? "week-on-week" : "year-on-year"} change. Lower pinball loss rewards useful uncertainty, while coverage alone can reward excessively wide intervals. An 80% band is nominal, not guaranteed coverage.</p>
    <details><summary>Accessible forecast values &amp; observed outcomes</summary><div className={styles.scroll}><table><thead><tr><th scope="col">{hourly?"Hour (UTC)":daily ? "Date" : "Month"}</th><th scope="col">Observed</th>{forecasts.map(m=><th key={m.id} scope="col">{m.name}: q10 / median / q90</th>)}</tr></thead><tbody>{Array.from({length:data.horizon},(_,i)=><tr key={i}><th scope="row">{label(forecastDate(origin,i+1,frequency))}</th><td>{actual[i] ? fmt(actual[i].value) : hourly?"Not yet published":"Not yet observed"}</td>{forecasts.map(m=><td key={m.id}>{m.entry ? m.entry.quantiles[i].map(fmt).join(" / ") : "Pending"}</td>)}</tr>)}</tbody></table></div></details>
    <div className={styles.footer}><a href={artifactUrl} download>Download observations, forecasts &amp; provenance ↓</a><span>{data.generatedAt ? `Computed ${data.generatedAt.slice(0,10)}` : "No inference run published"}</span></div>
    <details><summary>Model provenance</summary>{data.models.map(m=><p key={m.id}><a href={m.sourceUrl ?? `https://huggingface.co/${m.model}`}>{m.model}</a><br/>{m.kind === "fitted" ? "Fitting recipe" : "Weights"}: <code>{m.revision}</code> · package {m.packageVersion}{m.kind === "fitted" && <><br/>Refitted using only the selected training prefix; native Gaussian 80% ARIMA prediction interval.</>}</p>)}</details>
  </section>;
}
