"use client";

import { useEffect, useState } from "react";
import { ForecastPlot } from "./ForecastPlot";
import styles from "./ForecastComparison.module.css";

type Point = { date: string; value: number };
type Scores = { mae: number; mase: number | null; pinball: number; coverage: number; width: number };
type Entry = { origin: string; inputHash: string; quantiles: number[][]; scores: Scores | null };
export type Comparison = {
  seriesId?: string; title?: string; artifactUrl?: string;
  frequency?: "daily" | "monthly"; seasonLength?: number;
  status: string; generatedAt: string | null; horizon: number; contextLimit: number;
  observations: Point[]; source: { source: string; sourceUrl: string; retrievedAt: string; units: string };
  checkpoints: { origin: string; inputHash: string; contextCount: number; actual: Point[] }[];
  models: { id: string; model: string; revision: string; packageVersion: string; entries: Entry[] }[];
};
const CATALOG = [
  { id: "chronos-2", name: "Chronos-2", detail: "Amazon · pretrained quantiles", color: "#157f78", dash: "" },
  { id: "timesfm-2.5", name: "TimesFM 2.5", detail: "Google · continuous quantile head", color: "#bb5b2b", dash: "8 3" },
  { id: "timestral", name: "Timestral 209M", detail: "Mistral · pretrained quantiles", color: "#7560b5", dash: "2 3" },
];
const fmt = (n: number | null) => n === null ? "—" : n.toFixed(2);
function advance(origin: string, step: number, daily: boolean) {
  const d = new Date(origin + "T00:00:00Z"); if (daily) d.setUTCDate(d.getUTCDate() + step); else d.setUTCMonth(d.getUTCMonth() + step);
  return d.toISOString().slice(0, 10);
}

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
        if ((initialData.seriesId && next.seriesId !== initialData.seriesId) || next.status !== "ready" || next.models?.length !== 3 || !next.observations?.length || !next.checkpoints?.length) return;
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
  const daily = data.frequency === "daily";
  const period = daily ? "days" : "months";
  const units = data.source.units || (daily ? "GWh" : "TWh");
  const seriesName = data.title ?? "German electricity demand";
  const label = (date: string) => daily ? date : date.slice(0,7);
  const lastObservation = data.observations.at(-1)!.date;
  const stale = now !== null && daily && (now-Date.parse(lastObservation+"T00:00:00Z"))/86400000 > 3;
  const refreshLate = now !== null && daily && (now-Date.parse(data.source.retrievedAt))/3600000 > 12;
  const [visible, setVisible] = useState(CATALOG.map(m => m.id));
  const [scope, setScope] = useState("all");
  const checkpoint = data.checkpoints[index];
  const ready = data.status === "ready" && !!checkpoint && CATALOG.every(m => data.models.some(x => x.id === m.id));
  const origin = checkpoint?.origin ?? data.observations.at(-1)!.date;
  const actual = checkpoint?.actual ?? [];
  const forecasts = CATALOG.map(model => ({ ...model,
    entry: data.models.find(m => m.id === model.id)?.entries.find(e => e.origin === origin) }));
  const forecastDates = Array.from({length:data.horizon}, (_,i)=>advance(origin,i+1,daily));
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
    <div className={styles.heading}><div><h2 id="comparison-title">Three models. {daily ? "Four weeks ahead." : "One unknown year."}</h2></div><span className={styles.badge}>{ready ? "Official weights · CPU inference" : "Computation pending"}</span></div>
    <div className={styles.freshness} aria-label="Data freshness"><span><strong>Last observation</strong> {lastObservation}</span><span><strong>Source checked</strong> {data.source.retrievedAt.replace("T"," ").slice(0,16)} UTC</span><span><strong>Forecast computed</strong> {data.generatedAt?.replace("T"," ").slice(0,16) ?? "Pending"} UTC</span><span>{daily ? "Refreshes every 6 hours" : "Monthly source archive"}</span></div>
    {stale && <p role="status" className={styles.pending}>Source delayed: the last observation is more than three days old. The previous forecast is retained with its original cutoff.</p>}
    {refreshLate && <p role="status" className={styles.pending}>Refresh overdue: the source has not been checked in over 12 hours. Values below are the last successful publication.</p>}
    <p className={styles.caption}>Same {data.contextLimit} {period} of history · {data.horizon}-{daily ? "day" : "month"} horizon · medians and central 80% prediction intervals</p>
    {!ready && <p role="status" className={styles.pending}>No complete pretrained comparison has been published yet. The chart shows recorded observations only. GitHub Actions must successfully run all three official models before forecast curves and scores appear.</p>}
    <div className={styles.controls}><label>Forecast origin<select aria-label="Forecast origin" value={index} onChange={e => setSelectedOrigin(Number(e.target.value) === data.checkpoints.length-1 ? null : data.checkpoints[Number(e.target.value)].origin)} disabled={!ready}>
      {data.checkpoints.length ? data.checkpoints.map((c,i) => <option key={c.origin} value={i}>{label(c.origin)} · {c.actual.length === data.horizon ? "held out" : "live forecast"}</option>) : <option value={0}>Awaiting computation</option>}
    </select></label><p>{ready ? `${checkpoint.contextCount} training ${period} · ${actual.length} later observations` : "Observation archive loaded"}<br/>Units: {units} · {seriesName}</p></div>
    <fieldset className={styles.legend}><legend>Show forecasts and intervals</legend>{forecasts.map(m => <label key={m.id} style={{ borderColor: m.color }}><input type="checkbox" checked={visible.includes(m.id)} onChange={() => setVisible(v => v.includes(m.id) ? v.filter(k => k !== m.id) : [...v,m.id])}/><strong style={{color:m.color}}>{m.name}</strong><small>{m.entry ? m.detail : "Awaiting genuine model output"}</small></label>)}</fieldset>
    <ForecastPlot label={seriesName} observations={chartObservations} origin={origin} dates={forecastDates} units={units}
      forecasts={forecasts.filter(m=>visible.includes(m.id) && m.entry).map(m=>({...m,quantiles:m.entry!.quantiles}))}/>
    <div className={styles.scoreHeading}><h3>Accuracy &amp; uncertainty</h3><label>Score window <select value={scope} onChange={e => setScope(e.target.value)}><option value="checkpoint">Selected checkpoint</option><option value="all">All matched historical checkpoints ({complete.length})</option></select></label></div>
    <div className={styles.scroll}><table><caption>{scope === "all" ? `Equal-weight average over ${complete.length} common, complete ${data.horizon}-${daily ? "day" : "month"} windows` : `Next ${data.horizon} ${period} after ${label(origin)}; live origins are unscored`}</caption><thead><tr><th scope="col">Model</th><th scope="col">MAE ↓</th><th scope="col">MASE ↓</th><th scope="col">Mean pinball ↓</th><th scope="col">80% coverage</th><th scope="col">Mean width</th></tr></thead><tbody>{forecasts.map(m=>{const s=scores(m.id);return <tr key={m.id}><th scope="row">{m.name}</th><td>{s ? fmt(s.mae) : "—"}</td><td>{s ? fmt(s.mase) : "—"}</td><td>{s ? fmt(s.pinball) : "—"}</td><td>{s ? `${(s.coverage*100).toFixed(1)}%` : "—"}</td><td>{s ? fmt(s.width) : "—"}</td></tr>;})}</tbody></table></div>
    <p className={styles.caption}>MAE, pinball and width are in {units}. MASE uses only training data: mean absolute {data.seasonLength === 1 ? "day-on-day" : daily ? "week-on-week" : "year-on-year"} change. Lower pinball loss rewards useful uncertainty, while coverage alone can reward excessively wide intervals. An 80% band is nominal, not guaranteed coverage.</p>
    <details><summary>Accessible forecast values &amp; observed outcomes</summary><div className={styles.scroll}><table><thead><tr><th scope="col">{daily ? "Date" : "Month"}</th><th scope="col">Observed</th>{forecasts.map(m=><th key={m.id} scope="col">{m.name}: q10 / median / q90</th>)}</tr></thead><tbody>{Array.from({length:data.horizon},(_,i)=><tr key={i}><th scope="row">{label(advance(origin,i+1,daily))}</th><td>{actual[i] ? fmt(actual[i].value) : "Not yet observed"}</td>{forecasts.map(m=><td key={m.id}>{m.entry ? m.entry.quantiles[i].map(fmt).join(" / ") : "Pending"}</td>)}</tr>)}</tbody></table></div></details>
    <div className={styles.footer}><a href={artifactUrl} download>Download observations, forecasts &amp; provenance ↓</a><span>{data.generatedAt ? `Computed ${data.generatedAt.slice(0,10)}` : "No inference run published"}</span></div>
    <details><summary>Model revisions</summary>{data.models.map(m=><p key={m.id}><a href={`https://huggingface.co/${m.model}`}>{m.model}</a><br/>Weights: <code>{m.revision}</code> · package {m.packageVersion}</p>)}</details>
  </section>;
}
