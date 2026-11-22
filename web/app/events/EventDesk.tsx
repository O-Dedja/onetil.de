"use client";

import { useState, useSyncExternalStore } from "react";
import { ConceptTerm } from "@/components/ui/ConceptGuide";
import { brier, dateLabel, percent, periodLabel, questionTitle, reading, stamp, topicIds, topics,
  type Check, type PublishedQuestion, type Reading, type ScoreRow, type Topic } from "@/lib/event-forecasts";
import styles from "./events.module.css";

function listenTopic(change: () => void) {
  window.addEventListener("hashchange", change);
  return () => window.removeEventListener("hashchange", change);
}
function selectedTopic(): Topic {
  return topicIds.find(topic => "#" + topic === window.location.hash) ?? "claims";
}
function tick(change: () => void) {
  const timer = window.setInterval(change, 60_000);
  return () => window.clearInterval(timer);
}
const nowMinute = () => Math.floor(Date.now() / 60_000) * 60_000;

function ProbabilityRow({ label, p, emphasis, range }: { label: string; p: number; emphasis?: boolean; range?: [number, number] }) {
  return <div className={styles.probRow} data-emphasis={emphasis || undefined}>
    <span>{label}</span>
    <div className={styles.track} aria-hidden="true">
      <i className={styles.fill} style={{ width: percent(p) }} />
      {range && <i className={styles.spread} style={{ left: percent(range[0]), width: percent(range[1] - range[0]) }} />}
      <b className={styles.dot} style={{ left: percent(p) }} />
    </div>
    <strong>{percent(p)}</strong>
  </div>;
}

function History({ points, topic, strike }: { points: Reading[]; topic: Topic; strike: number }) {
  const values = [...points.map(p => p[1]), strike];
  const min = Math.min(...values), max = Math.max(...values);
  const start = Date.parse(points[0][0]), end = Date.parse(points[points.length - 1][0]);
  const x = (day: string) => 6 + 468 * (Date.parse(day) - start) / Math.max(1, end - start);
  const y = (v: number) => 52 - 46 * (v - min) / (max - min || 1);
  const path = points.map(([d, v], i) => {
    const gap = i > 0 && Date.parse(d) - Date.parse(points[i - 1][0]) > (topic === "claims" ? 8 : 32) * 86400000;
    return (i === 0 || gap ? "M" : "L") + x(d) + " " + y(v);
  }).join(" ");
  return <figure className={styles.history}>
    <svg viewBox="0 0 480 60" role="img" aria-label={`Last ${points.length} releases of ${topics[topic].series}, from ${reading(topic, points[0][1])} to ${reading(topic, points.at(-1)![1])}. Dashed line at ${reading(topic, strike)}.`}>
      <path d={`M0 ${y(strike)}H480`} className={styles.threshold} />
      <path d={path} className={styles.seriesLine} />
      {points.map(([d, v]) => <circle key={d} cx={x(d)} cy={y(v)} r="2.2" />)}
    </svg>
    <figcaption><span>{dateLabel(points[0][0], topic !== "claims")}</span><span>Dashed · question threshold</span><span>{dateLabel(points.at(-1)![0], topic !== "claims")}</span></figcaption>
  </figure>;
}

function Weighting({ q, marketWeight }: { q: PublishedQuestion; marketWeight: number }) {
  const [weight, setWeight] = useState(Math.round(100 * marketWeight));
  const { market, evidence } = q.latest;
  return <details className={styles.disclosure}>
    <summary>Try your own weighting</summary>
    <div className={styles.experiment}>
      <label htmlFor="market-weight">Weight on the market <strong>{weight}%</strong></label>
      <input id="market-weight" type="range" min="0" max="100" step="1" value={weight}
        onChange={e => setWeight(Number(e.currentTarget.value))} />
      <div className={styles.weightEnds}><span>Past releases only</span><span>Market only</span></div>
      <p>Your chance of Yes <output htmlFor="market-weight">{percent((weight * market + (100 - weight) * evidence.probability) / 100)}</output></p>
      <small>The published forecast keeps its original weighting.</small>
    </div>
  </details>;
}

function QuestionView({ q, check, marketWeight }: { q: PublishedQuestion; check: Check; marketWeight: number }) {
  const now = useSyncExternalStore(tick, nowMinute, () => 0);
  const info = topics[q.topic], snap = q.latest, e = snap.evidence;
  const last = e.recent.at(-1)!;
  const closed = now >= Date.parse(q.close);
  const stale = now - Date.parse(snap.at) > 12 * 3600000;
  const status = q.settlement ? (q.settlement.result === "void" ? "Voided" : "Resolved · " + q.settlement.result.toUpperCase())
    : closed ? "Awaiting settlement" : stale || check.issue ? "Last available forecast" : "Pre-release forecast";
  return <article className={styles.question} aria-labelledby="release-question">
    <p className={styles.dateline}>{periodLabel(q)} <span>·</span> {status}</p>
    <h2 id="release-question">{questionTitle(q)}</h2>
    <p className={styles.release}>Market close · {stamp(q.close)}</p>
    <section className={styles.probabilities} aria-label="Chance of a Yes outcome">
      <div className={styles.chartTitle}><h3>Chance of Yes</h3><span>Captured {stamp(snap.at)}</span></div>
      <ProbabilityRow label="Notebook" p={snap.combined} emphasis />
      <ProbabilityRow label="Market" p={snap.market} range={[snap.bid, snap.ask]} />
      <ProbabilityRow label="Past releases" p={e.probability} />
      <div className={styles.axis} aria-hidden="true"><div><span>0%</span><span>50%</span><span>100%</span></div></div>
      <p>The notebook gives {percent(marketWeight)} weight to the <ConceptTerm id="market-probability">market price</ConceptTerm> and {percent(1 - marketWeight)} to the estimate from past releases.</p>
    </section>
    {check.issue && <p className={styles.notice}>{check.issue} Checked {stamp(check.at)}.</p>}
    {stale && !closed && !check.issue && <p className={styles.notice}>The last quote is over 12 hours old. Its capture time is shown above.</p>}
    <section className={styles.evidence}>
      <h3>What the data say</h3>
      <div className={styles.readings}>
        <div><span>{info.series}</span><strong>{reading(q.topic, last[1])}</strong><small>{dateLabel(e.origin, q.topic !== "claims")}</small></div>
        <div><span>{info.signal}</span><strong>{reading(q.topic, e.signalValue)}</strong><small>{dateLabel(e.signalDate, q.topic !== "claims")}</small></div>
      </div>
      <History points={e.recent} topic={q.topic} strike={q.strike} />
      <p>Of the {e.count} most similar past {q.topic === "claims" ? "weeks" : "months"}, <strong>{e.matches}</strong> produced a change that would meet this question’s threshold{q.topic === "inflation" ? " in the following month" : " from today’s reading"}.</p>
    </section>
    <Weighting q={q} marketWeight={marketWeight} />
    <details className={styles.disclosure}><summary>Prices at nearby thresholds</summary>
      <p>These Yes prices refer to the same release. The highlighted row is the question tracked here.</p>
      <table><thead><tr><th>{q.topic === "claims" ? "At least" : "Above"}</th><th>Bid–ask</th><th>Midpoint</th></tr></thead>
        <tbody>{snap.ladder.map(row => <tr key={row.ticker} className={row.ticker === q.ticker ? styles.selectedRow : undefined}>
          <th>{reading(q.topic, row.strike)}</th><td>{percent(row.bid)} – {percent(row.ask)}</td><td>{percent(row.market)}</td>
        </tr>)}</tbody></table>
    </details>
    <details className={styles.disclosure}><summary>Sources, rules and calculation</summary>
      <h4>What counts as Yes</h4><p>{q.rule}</p>{q.additionalRules && <p>{q.additionalRules}</p>}
      <h4>How the forecast is made</h4>
      <p>For each release we follow the eligible threshold whose quoted midpoint starts closest to 50%. We keep that threshold through settlement. Both sides must have prices strictly inside 0–100% and at most ten percentage points apart.</p>
      <p>{info.method} Rank past periods by distance on those two measures after scaling each by its historical spread. This snapshot has {e.available} eligible historical pairs. Adding half a Yes and half a No to the nearest {e.count} keeps the estimate away from certainty.</p>
      <p>The published blend is a fixed research choice. Market participants can already see these releases, so the two inputs may overlap. Official histories can be revised. The saved inputs and first forecast preserve what was available at collection.</p>
      <p>Public quotes are checked every six hours. The score uses the exchange’s final Yes or No settlement.</p>
      <div className={styles.sources}><a href={info.targetUrl}>{info.series}</a><a href={info.signalUrl}>{info.signal}</a>
        <a href={`https://api.elections.kalshi.com/trade-api/v2/markets/${q.ticker}`}>Kalshi contract data</a>
        <a href="/events/record.json" download>Download the record</a></div>
      <small>Economic observations from {info.source}.</small>
    </details>
  </article>;
}

function Scorecard({ rows }: { rows: ScoreRow[] }) {
  const settled = rows.filter(r => r.settlement?.result === "yes" || r.settlement?.result === "no");
  const mean = (key: "combined" | "market") => (settled.reduce((total, r) => total + brier(r[key], r.settlement!.result === "yes"), 0) / settled.length).toFixed(3);
  return <section className={styles.score} aria-labelledby="score-heading">
    <h2 id="score-heading">The forecast record</h2>
    <p>Each question counts once. We compare the first published forecast with the market midpoint captured alongside it. A lower <ConceptTerm id="brier-score">Brier score</ConceptTerm> means a closer forecast.</p>
    {settled.length ? <p><strong>{settled.length} resolved</strong> · Mean score · Notebook {mean("combined")} · Market {mean("market")}</p>
      : <p className={styles.scoreNote}>The first forecasts are on record. Scores appear when the questions settle.</p>}
    <details className={styles.disclosure}><summary>First forecasts ({rows.length})</summary>
      <ul className={styles.record}>{rows.map(r => <li key={r.ticker}><div><strong>{questionTitle(r)}</strong><span>{periodLabel(r)} · Issued {stamp(r.at)}</span></div>
        <div><span>Notebook {percent(r.combined)} · Market {percent(r.market)}</span>
          <small>{r.settlement ? r.settlement.result === "void" ? "Voided · excluded" : `Resolved ${r.settlement.result}${r.settlement.value ? " (" + r.settlement.value + ")" : ""} · Scores ${brier(r.combined, r.settlement.result === "yes").toFixed(3)} / ${brier(r.market, r.settlement.result === "yes").toFixed(3)}` : "Awaiting result"}</small></div></li>)}</ul>
    </details>
  </section>;
}

export function EventDesk({ questions, checks, rows, marketWeight }: { questions: PublishedQuestion[]; checks: Record<Topic, Check>; rows: ScoreRow[]; marketWeight: number }) {
  const topic = useSyncExternalStore(listenTopic, selectedTopic, () => "claims" as Topic);
  const selected = questions.find(q => q.topic === topic);
  return <div className={styles.page}>
    <header className={styles.hero}><p className="eyebrow">United States · Economic releases</p><h1>Event forecasts.</h1>
      <p>What will the next release say? Compare the market’s answer with the evidence from similar weeks and months. Return after the release to see which came closer.</p></header>
    <div className={styles.desk}>
      <nav className={styles.index} aria-label="Choose a forecast question"><h2>Questions</h2>
        {topicIds.map(id => <a key={id} href={`#${id}`} aria-current={topic === id ? "true" : undefined}><span>{topics[id].label}</span><small>{topics[id].cadence}</small></a>)}</nav>
      <div className={styles.body}>{selected ? <QuestionView key={selected.ticker} q={selected} check={checks[topic]} marketWeight={marketWeight} />
        : <section><h2>{topics[topic].label}</h2><p>{checks[topic]?.issue ?? "Waiting for a complete pre-release snapshot."}</p></section>}
        <Scorecard rows={rows} /></div>
    </div>
  </div>;
}
