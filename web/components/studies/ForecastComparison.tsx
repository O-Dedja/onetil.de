"use client";

import { useState } from "react";
import styles from "./ForecastComparison.module.css";

type Point = { date: string; value: number };
type Scores = { mae: number; mase: number | null; pinball: number; coverage: number; width: number };
type Entry = { origin: string; inputHash: string; quantiles: number[][]; scores: Scores | null };
export type Comparison = {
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
function month(origin: string, step: number) {
  const d = new Date(origin + "T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() + step);
  return d.toISOString().slice(0, 10);
}

export function ForecastComparison({ data }: { data: Comparison }) {
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(CATALOG.map(m => m.id));
  const [scope, setScope] = useState("checkpoint");
  const checkpoint = data.checkpoints[index];
  const ready = data.status === "ready" && !!checkpoint && CATALOG.every(m => data.models.some(x => x.id === m.id));
  const origin = checkpoint?.origin ?? data.observations.at(-1)!.date;
  const history = data.observations.filter(p => p.date <= origin).slice(-36);
  const actual = checkpoint?.actual ?? [];
  const forecasts = CATALOG.map(model => ({ ...model, saved: data.models.find(m => m.id === model.id),
    entry: data.models.find(m => m.id === model.id)?.entries.find(e => e.origin === origin) }));
  const values = [...history.map(p => p.value), ...actual.map(p => p.value), ...forecasts.filter(m => visible.includes(m.id)).flatMap(m => m.entry?.quantiles.flat() ?? [])];
  const min = Math.floor(Math.min(...values) - 3), max = Math.ceil(Math.max(...values) + 3);
  const W = 1000, H = 390, left = 64, right = 22, top = 25, bottom = 48;
  const count = history.length + data.horizon;
  const x = (i: number) => left + i / (count - 1) * (W-left-right);
  const y = (v: number) => top + (max-v)/(max-min)*(H-top-bottom);
  const path = (points: number[][]) => points.map(([a,b], i) => `${i ? "L" : "M"}${a.toFixed(2)},${b.toFixed(2)}`).join(" ");
  const complete = data.checkpoints.filter(c => c.actual.length === data.horizon && data.models.every(m => m.entries.some(e => e.origin === c.origin && e.inputHash === c.inputHash && e.scores)));
  const scores = (id: string): Scores | null => {
    const model = data.models.find(m => m.id === id);
    const rows = scope === "checkpoint" ? model?.entries.filter(e => e.origin === origin && e.inputHash === checkpoint?.inputHash && e.scores) : model?.entries.filter(e => complete.some(c => c.origin === e.origin) && e.scores);
    if (!rows?.length) return null;
    const mean = (key: keyof Scores) => rows.reduce((n, e) => n + (e.scores![key] ?? 0), 0)/rows.length;
    return { mae: mean("mae"), mase: rows.some(e => e.scores!.mase === null) ? null : mean("mase"), pinball: mean("pinball"), coverage: mean("coverage"), width: mean("width") };
  };
  return <section className={styles.explorer} aria-labelledby="comparison-title">
    <div className={styles.heading}><div><p className="eyebrow">A common starting line</p><h2 id="comparison-title">Three models. One unknown year.</h2></div><span className={styles.badge}>{ready ? "Official weights · CPU inference" : "Computation pending"}</span></div>
    <p>Every model sees the same last {data.contextLimit} months available at the selected origin and predicts the next {data.horizon}. Lines show medians; shaded bands show the central 80% prediction interval. Later observations stay visible for comparison.</p>
    {!ready && <p role="status" className={styles.pending}>No complete pretrained comparison has been published yet. The chart shows recorded demand only. GitHub Actions must successfully run all three official models before forecast curves and scores appear.</p>}
    <div className={styles.controls}><label>Forecast origin<select aria-label="Forecast origin" value={index} onChange={e => setIndex(Number(e.target.value))} disabled={!ready}>
      {data.checkpoints.length ? data.checkpoints.map((c,i) => <option key={c.origin} value={i}>{c.origin.slice(0,7)} · {c.actual.length === data.horizon ? "held out" : "live forecast"}</option>) : <option value={0}>Awaiting computation</option>}
    </select></label><p>{ready ? `${checkpoint.contextCount} training months · ${actual.length} later observations` : "Observation archive loaded"}<br/>Units: TWh · monthly Germany demand</p></div>
    <fieldset className={styles.legend}><legend>Show forecasts and intervals</legend>{forecasts.map(m => <label key={m.id} style={{ borderColor: m.color }}><input type="checkbox" checked={visible.includes(m.id)} onChange={() => setVisible(v => v.includes(m.id) ? v.filter(k => k !== m.id) : [...v,m.id])}/><strong style={{color:m.color}}>{m.name}</strong><small>{m.entry ? m.detail : "Awaiting genuine model output"}</small></label>)}</fieldset>
    <svg viewBox={`0 0 ${W} ${H}`} className={styles.chart} role="img" aria-label={`Germany electricity demand at ${origin}. Observations and three model medians with central 80 percent intervals.`}>
      {[0,1,2,3,4].map(i => {const v = min+(max-min)*i/4; return <g key={i}><line x1={left} x2={W-right} y1={y(v)} y2={y(v)} stroke="currentColor" opacity=".12"/><text x={left-10} y={y(v)+4} textAnchor="end">{v.toFixed(0)}</text></g>;})}
      <text x={left} y={15}>TWh</text>
      <line x1={x(history.length-1)} x2={x(history.length-1)} y1={top} y2={H-bottom} stroke="currentColor" strokeDasharray="4 4" opacity=".5"/>
      {forecasts.filter(m => visible.includes(m.id) && m.entry).map(m => { const q=m.entry!.quantiles; const lower=q.map((r,i)=>[x(history.length+i),y(r[0])]); const upper=q.map((r,i)=>[x(history.length+i),y(r[2])]).reverse();return <g key={m.id}><path d={path([...lower,...upper])+" Z"} fill={m.color} opacity=".12"/><path d={path([[x(history.length-1),y(history.at(-1)!.value)],...q.map((r,i)=>[x(history.length+i),y(r[1])])])} fill="none" stroke={m.color} strokeWidth="2.5" strokeDasharray={m.dash}/></g>;})}
      <path d={path([...history,...actual].map((p,i)=>[x(i),y(p.value)]))} fill="none" stroke="currentColor" strokeWidth="2"/>
      {[0,12,24,history.length-1,count-1].filter((v,i,a)=>a.indexOf(v)===i).map(i=><text key={i} x={x(i)} y={H-18} textAnchor="middle">{i<history.length ? history[i]?.date.slice(0,7) : month(origin,i-history.length+1).slice(0,7)}</text>)}
    </svg><p className={styles.caption}>Solid neutral line: recorded demand. Vertical rule: forecast origin. All three forecasts share one scale; none are shifted to fit later observations.</p>
    <div className={styles.scoreHeading}><h3>Accuracy &amp; uncertainty</h3><label>Score window <select value={scope} onChange={e => setScope(e.target.value)}><option value="checkpoint">Selected checkpoint</option><option value="all">All matched historical checkpoints ({complete.length})</option></select></label></div>
    <div className={styles.scroll}><table><caption>{scope === "all" ? `Equal-weight average over ${complete.length} common, complete 12-month windows` : `Twelve months after ${origin.slice(0,7)}; live origins are unscored`}</caption><thead><tr><th scope="col">Model</th><th scope="col">MAE ↓</th><th scope="col">Seasonal MASE ↓</th><th scope="col">Mean pinball ↓</th><th scope="col">80% coverage</th><th scope="col">Mean width</th></tr></thead><tbody>{forecasts.map(m=>{const s=scores(m.id);return <tr key={m.id}><th scope="row">{m.name}</th><td>{s ? fmt(s.mae) : "—"}</td><td>{s ? fmt(s.mase) : "—"}</td><td>{s ? fmt(s.pinball) : "—"}</td><td>{s ? `${(s.coverage*100).toFixed(1)}%` : "—"}</td><td>{s ? fmt(s.width) : "—"}</td></tr>;})}</tbody></table></div>
    <p className={styles.caption}>MAE, pinball and width are in TWh. MASE uses only training data: mean absolute year-on-year change. Lower pinball loss rewards useful uncertainty, while coverage alone can reward excessively wide intervals. An 80% band is nominal, not guaranteed coverage.</p>
    <details><summary>Accessible forecast values &amp; observed outcomes</summary><div className={styles.scroll}><table><thead><tr><th scope="col">Month</th><th scope="col">Observed</th>{forecasts.map(m=><th key={m.id} scope="col">{m.name}: q10 / median / q90</th>)}</tr></thead><tbody>{Array.from({length:data.horizon},(_,i)=><tr key={i}><th scope="row">{month(origin,i+1).slice(0,7)}</th><td>{actual[i] ? fmt(actual[i].value) : "Not yet observed"}</td>{forecasts.map(m=><td key={m.id}>{m.entry ? m.entry.quantiles[i].map(fmt).join(" / ") : "Pending"}</td>)}</tr>)}</tbody></table></div></details>
    <div className={styles.footer}><a href="/studies/forecast-comparison.json" download>Download observations, forecasts &amp; provenance ↓</a><span>{data.generatedAt ? `Computed ${data.generatedAt.slice(0,10)}` : "No inference run published"}</span></div>
    <details><summary>Model revisions</summary>{data.models.map(m=><p key={m.id}><a href={`https://huggingface.co/${m.model}`}>{m.model}</a><br/>Weights: <code>{m.revision}</code> · package {m.packageVersion}</p>)}</details>
  </section>;
}
